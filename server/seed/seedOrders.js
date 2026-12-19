const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);
require("dotenv").config();

const mongoose = require("mongoose");
const Store = require("../models/Store");
const Rider = require("../models/Rider");
const Order = require("../models/Order");
const { buildDemoOrders, syncRiderCounts } = require("../services/demoDataService");

const seedOrders = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const stores = await Store.find({ isDemo: true }).sort("name");
  const riders = await Rider.find({ isDemo: true }).sort("phone");
  const existing = new Set(await Order.distinct("customerPhone"));

  // One-time backfill for orders seeded before the isDemo flag existed. An order is
  // flagged only if phone, name AND demo store all match what this seed generates.
  const all = buildDemoOrders({ stores, riders, load: new Map() });
  const backfill = await Order.bulkWrite(
    all.map((o) => ({
      updateOne: {
        filter: { customerPhone: o.customerPhone, customerName: o.customerName, store: o.store, isDemo: { $ne: true } },
        update: { $set: { isDemo: true } },
      },
    }))
  );

  // Add only the orders that are missing, respecting riders' current load
  const load = new Map();
  for (const r of riders) {
    load.set(String(r._id), await Order.countDocuments({ rider: r._id, status: { $in: ["rider_assigned", "picked_up"] } }));
  }
  const docs = buildDemoOrders({ stores, riders, load, skipPhones: existing });
  if (docs.length) await Order.collection.insertMany(docs);
  await syncRiderCounts(riders);

  console.log(`${docs.length} orders added, ${backfill.modifiedCount} existing orders marked as demo.`);
  await mongoose.disconnect();
};

seedOrders().catch((error) => {
  console.error("Seed error:", error.message);
  process.exit(1);
});
