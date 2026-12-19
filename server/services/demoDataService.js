// Single source of truth for demo data. Used by the seed scripts and the reset API.
// Reset code finds demo records ONLY through the `isDemo` flag, never by name, email or phone.
const Store = require("../models/Store");
const Rider = require("../models/Rider");
const Order = require("../models/Order");
const User = require("../models/User");

const ACTIVE = ["rider_assigned", "picked_up"];

const DEMO_STORES = [
  { name: "BeRAM Central Store", address: "Sitabuldi, Nagpur", location: { lat: 21.1458, lng: 79.0882 } },
  { name: "BeRAM Dharampeth Store", address: "Dharampeth, Nagpur", location: { lat: 21.1431, lng: 79.0585 } },
  { name: "BeRAM Manish Nagar Store", address: "Manish Nagar, Nagpur", location: { lat: 21.0918, lng: 79.0615 } },
  { name: "BeRAM Sadar Store", address: "Sadar, Nagpur", location: { lat: 21.1637, lng: 79.0805 } },
  { name: "BeRAM Pratap Nagar Store", address: "Pratap Nagar, Nagpur", location: { lat: 21.1135, lng: 79.0625 } },
];

// i = 1..10 are the seeded riders, i = 0 is the README demo rider (rider@beram.com)
const riderSpec = (i) =>
  i === 0
    ? { email: "rider@beram.com", phone: "9000000000", location: { lat: 21.146, lng: 79.088 } }
    : {
        email: `rider${i}@beram.com`,
        phone: `900000000${i}`,
        location: { lat: 21.1458 + i * 0.002, lng: 79.0882 + i * 0.002 },
      };
const RIDER_SPECS = Array.from({ length: 11 }, (_, i) => riderSpec(i));

// 200 orders: 14 live, then delivered with every 5th cancelled
const statusFor = (i) => {
  if (i < 8) return "rider_assigned";
  if (i < 14) return "picked_up";
  return i % 5 === 0 ? "cancelled" : "delivered";
};

// load: Map(riderId -> active orders already on that rider). Live demo orders only
// go to riders with a free slot, so the two-order limit is never broken.
function buildDemoOrders({ stores, riders, load, skipPhones = new Set(), now = Date.now() }) {
  const slots = new Map(load);
  const docs = [];
  for (let i = 0; i < 200; i++) {
    const phone = `70000${String(i).padStart(5, "0")}`;
    if (skipPhones.has(phone)) continue;
    const store = stores[i % stores.length];
    let status = statusFor(i);
    let rider = status === "cancelled" ? null : riders[i % riders.length];

    if (ACTIVE.includes(status)) {
      rider = riders.find((r) => (slots.get(String(r._id)) || 0) < 2);
      if (rider) slots.set(String(rider._id), (slots.get(String(rider._id)) || 0) + 1);
      else [status, rider] = ["delivered", riders[i % riders.length]];
    }

    const createdAt = new Date(now - (i + 1) * 3600 * 1000);
    const after = (min) => new Date(createdAt.getTime() + min * 60000);
    docs.push({
      store: store._id,
      customerName: `Customer ${i + 1}`,
      customerPhone: phone,
      customerLocation: {
        lat: store.location.lat + ((i % 7) - 3) * 0.003,
        lng: store.location.lng + ((i % 5) - 2) * 0.003,
      },
      orderAmount: 150 + ((i * 37) % 900),
      status,
      rider: rider ? rider._id : null,
      acceptedAt: status === "cancelled" ? null : after(1),
      pickedUpAt: ["picked_up", "delivered"].includes(status) ? after(10) : null,
      deliveredAt: status === "delivered" ? after(30) : null,
      isDemo: true,
      createdAt,
      updatedAt: createdAt,
    });
  }
  return docs;
}

// Make rider counters match the real orders in the database
async function syncRiderCounts(riders) {
  for (const r of riders) {
    const count = await Order.countDocuments({ rider: r._id, status: { $in: ACTIVE } });
    await Rider.updateOne({ _id: r._id }, { activeOrdersCount: count, isAvailable: count < 2 });
  }
}

// Active NON-demo orders already sitting on demo riders; reset must leave these alone
async function realLoad(riders) {
  const load = new Map();
  for (const r of riders) {
    load.set(String(r._id), await Order.countDocuments({ rider: r._id, isDemo: { $ne: true }, status: { $in: ACTIVE } }));
  }
  return load;
}

// Jobs pause while a reset runs, and a second reset is refused
let resetting = false;
const isResetting = () => resetting;

async function withLock(fn) {
  if (resetting) throw Object.assign(new Error("A reset is already running"), { code: "RESET_BUSY" });
  resetting = true;
  try {
    return await fn();
  } finally {
    resetting = false;
  }
}

async function loadDemoBase() {
  const stores = await Store.find({ isDemo: true }).sort("name");
  const riders = await Rider.find({ isDemo: true }).sort("phone");
  if (!stores.length || !riders.length) {
    throw Object.assign(new Error("No demo data found. Run `npm run seed` first."), { code: "NO_DEMO" });
  }
  return { stores, riders };
}

// Admin: restore all demo stores, riders and demo orders
const resetDemoData = () =>
  withLock(async () => {
    for (const s of DEMO_STORES) {
      await Store.updateOne(
        { isDemo: true, name: s.name },
        { $set: { address: s.address, location: s.location, isActive: true } },
        { upsert: true }
      );
    }

    for (const spec of RIDER_SPECS) {
      let rider = await Rider.findOne({ isDemo: true, phone: spec.phone });
      if (!rider) {
        // Recreate a deleted demo rider, but only if its login exists and has no rider yet
        const user = await User.findOne({ email: spec.email });
        if (user && !(await Rider.exists({ user: user._id }))) {
          rider = await Rider.create({ user: user._id, phone: spec.phone, currentLocation: spec.location, isDemo: true });
        }
      }
      if (rider) {
        await Rider.updateOne({ _id: rider._id }, { currentLocation: spec.location, locationUpdatedAt: null });
      }
    }

    const { stores, riders } = await loadDemoBase();
    const oldIds = await Order.distinct("_id", { isDemo: true });
    const docs = buildDemoOrders({ stores, riders, load: await realLoad(riders) });
    await Order.collection.insertMany(docs); // if this fails, nothing has been deleted yet
    await Order.deleteMany({ _id: { $in: oldIds }, isDemo: true });
    await syncRiderCounts(riders);
    return { stores: stores.length, riders: riders.length, orders: docs.length };
  });

// Rider: restore only this rider's location and demo orders
const resetDemoRider = (rider) =>
  withLock(async () => {
    const spec = RIDER_SPECS.find((s) => s.phone === rider.phone);
    if (!rider.isDemo || !spec) {
      throw Object.assign(new Error("This is not a demo rider account"), { code: "NOT_DEMO" });
    }
    const { stores, riders } = await loadDemoBase();
    const all = buildDemoOrders({ stores, riders, load: await realLoad(riders) });
    const mine = all.filter((d) => String(d.rider) === String(rider._id));

    const oldIds = await Order.distinct("_id", { isDemo: true, rider: rider._id });
    if (mine.length) await Order.collection.insertMany(mine); // insert first, delete after
    await Order.deleteMany({ _id: { $in: oldIds }, isDemo: true, rider: rider._id });
    await Rider.updateOne({ _id: rider._id }, { currentLocation: spec.location, locationUpdatedAt: null });
    await syncRiderCounts([rider]);
    return { orders: mine.length };
  });

module.exports = { DEMO_STORES, RIDER_SPECS, riderSpec, buildDemoOrders, syncRiderCounts, realLoad, resetDemoData, resetDemoRider, isResetting };
