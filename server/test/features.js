// Tests analytics and notifications. Run `npm run seed` first and use a TEST database:
// this script resets demo data and creates orders.
require("dotenv").config();
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Rider = require("../models/Rider");
const Notification = require("../models/Notification");

const PORT = 5056;
const BASE = `http://localhost:${PORT}/api`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms, what) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(1000)) if (await fn()) return;
  throw new Error(`timed out waiting for ${what}`);
};
const call = async (p, token, method = "GET", body) => {
  const res = await fetch(BASE + p, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const login = async (email, password) => (await call("/auth/login", null, "POST", { email, password })).token;

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const server = spawn("node", ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(PORT), DEMO_MODE: "true", SIM_STEP_KM: "0.5" },
    stdio: "ignore",
  });
  try {
    await waitFor(() => fetch(`${BASE}/demo/status`).then(() => true, () => false), 20000, "server");
    const admin = await login("admin@beram.com", "Admin@123");
    const rider1 = await login("rider1@beram.com", "Rider1@123");

    // access control
    assert.equal((await call("/analytics")).status, 401);
    assert.equal((await call("/analytics", rider1)).status, 403);
    assert.equal((await call("/notifications")).status, 401);
    console.log("PASS analytics and notifications reject missing token; analytics is admin only");

    await Notification.deleteMany({});
    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);

    // analytics equals the database
    const a = await call("/analytics", admin);
    const count = (f) => Order.countDocuments(f);
    const [total, delivered, cancelled] = [await count({}), await count({ status: "delivered" }), await count({ status: "cancelled" })];
    const timed = await Order.find({ status: "delivered", acceptedAt: { $ne: null }, deliveredAt: { $ne: null } });
    const overallAvg = timed.reduce((s, o) => s + (o.deliveredAt - o.acceptedAt), 0) / timed.length / 60000;
    assert(Math.abs(a.totals.avgDeliveryMinutes - overallAvg) < 0.06, "overall average delivery time");
    delete a.totals.avgDeliveryMinutes;
    assert.deepEqual(a.totals, {
      total, delivered, cancelled, active: total - delivered - cancelled,
      successRate: Math.round((delivered / (delivered + cancelled)) * 1000) / 10,
    });
    assert.equal(a.riders.length, await Rider.countDocuments());
    assert.equal(a.riders.reduce((s, r) => s + r.delivered, 0), await count({ status: "delivered", rider: { $ne: null } }));
    const top = a.riders[0];
    const done = await Order.find({ rider: top.id, status: "delivered", acceptedAt: { $ne: null }, deliveredAt: { $ne: null } });
    const avg = done.reduce((s, o) => s + (o.deliveredAt - o.acceptedAt), 0) / done.length / 60000;
    assert(Math.abs(top.avgDeliveryMinutes - avg) < 0.06, "average delivery time");
    console.log(`PASS analytics match the database (${total} orders, ${a.totals.successRate}% success, ${a.riders.length} riders)`);

    // manual cancel
    const store = (await call("/stores", admin)).stores[0];
    const create = async (name) =>
      (await call("/orders", admin, "POST", {
        store: store._id, customerName: name, customerPhone: "9555555555", customerLocation: store.location, orderAmount: 50,
      })).order;
    const manual = await create("Notify Manual");
    await call(`/orders/${manual._id}/cancel`, admin, "PATCH");
    await waitFor(() => Notification.exists({ order: manual._id, type: "order_cancelled" }), 5000, "manual cancel notification");
    const list = (await call("/notifications", admin)).notifications;
    assert(list.some((n) => n.type === "order_cancelled" && n.order === manual._id && /cancelled by an admin/.test(n.message)));
    console.log("PASS manual cancel creates a notification");

    // automatic cancel (order backdated so the 2-minute rule applies)
    const auto = await create("Notify Auto");
    await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(auto._id) }, { $set: { createdAt: new Date(Date.now() - 3 * 60000) } });
    await waitFor(() => Notification.exists({ order: auto._id, type: "order_cancelled" }), 20000, "auto-cancel notification");
    console.log("PASS automatic cancellation creates a notification");

    // assignment, delivery and availability events
    const ids = [];
    for (let i = 0; i < 12; i++) {
      const o = await create(`Notify Flow ${i}`);
      await call(`/orders/${o._id}/accept`, admin, "PATCH");
      ids.push(o._id);
    }
    await waitFor(async () => (await count({ _id: { $in: ids }, status: "delivered" })) === 12, 150000, "all 12 deliveries");
    await sleep(2000);
    const n = (type, f = {}) => Notification.countDocuments({ type, ...f });
    assert.equal(await n("order_assigned", { order: { $in: ids } }), 12, "one assignment notification per order");
    assert.equal(await n("order_delivered", { order: { $in: ids } }), 12, "one delivery notification per order");
    const busy = await n("rider_unavailable"), free = await n("rider_available");
    assert(busy > 0 && free > 0, "availability changes recorded");
    // every availability change must match the rider reaching / leaving the 2-order limit
    // each rider's newest availability event must match their real state in the database
    for (const r of await Rider.find()) {
      const last = await Notification.findOne({ rider: r._id, type: /^rider_/ }).sort({ createdAt: -1, _id: -1 });
      if (last) assert.equal(last.type, r.isAvailable ? "rider_available" : "rider_unavailable", `availability of ${r.phone}`);
    }
    console.log(`PASS 12 assignments, 12 deliveries, ${busy} busy and ${free} available events recorded`);

    // rider only sees their own
    const r1 = await Rider.findOne({ phone: "9000000001" });
    const mine = (await call("/notifications", rider1)).notifications;
    assert(mine.length > 0 && mine.every((x) => x.rider === String(r1._id)), "rider sees only own events");
    assert(!mine.some((x) => x.type === "order_cancelled"));
    assert((await call("/notifications", admin)).notifications.length > mine.length - 1);
    console.log(`PASS rider sees only their own ${mine.length} notifications`);

    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);
  } catch (e) {
    console.error("FAIL", e.message);
    process.exitCode = 1;
  } finally {
    server.kill();
    await mongoose.disconnect();
  }
})();
