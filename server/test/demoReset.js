// Tests the demo reset feature. Run `npm run seed` first, and use a TEST database:
// this script modifies demo data and creates (then removes) a few non-demo records.
require("dotenv").config();
const assert = require("assert");
const path = require("path");
const { spawn } = require("child_process");
const mongoose = require("mongoose");
const User = require("../models/User");
const Store = require("../models/Store");
const Rider = require("../models/Rider");
const Order = require("../models/Order");

const PORT = 5055;
const BASE = `http://localhost:${PORT}/api`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ACTIVE = ["rider_assigned", "picked_up"];
const J = (x) => JSON.stringify(x);

// Start a server with DEMO_MODE set; riders barely move so order data stays stable
const startServer = async (demoMode) => {
  const proc = spawn("node", ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT: String(PORT), DEMO_MODE: String(demoMode), SIM_STEP_KM: "0.00001" },
    stdio: "ignore",
  });
  for (let i = 0; i < 40; i++) {
    try { await fetch(`${BASE}/demo/status`); return proc; } catch { await sleep(500); }
  }
  throw new Error("server did not start");
};

const call = async (p, token, method = "GET", body) => {
  const res = await fetch(BASE + p, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && J(body),
  });
  return { status: res.status, ...(await res.json().catch(() => ({}))) };
};
const login = async (email, password) => (await call("/auth/login", null, "POST", { email, password })).token;
const counts = async (match) =>
  Object.fromEntries((await Order.aggregate([{ $match: match }, { $group: { _id: "$status", n: { $sum: 1 } } }])).map((r) => [r._id, r.n]));
const nonDemo = async () =>
  J({
    stores: await Store.find({ isDemo: { $ne: true } }).sort("_id").lean(),
    riders: await Rider.find({ isDemo: { $ne: true } }).sort("_id").lean(),
    orders: await Order.find({ isDemo: { $ne: true } }).sort("_id").lean(),
    users: await User.find({ email: /^reset-test/ }).lean(),
  });

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  let server = await startServer(true);
  const created = {};
  try {
    const admin = await login("admin@beram.com", "Admin@123");
    const rider = await login("rider@beram.com", "Rider@123");
    const rider1 = await login("rider1@beram.com", "Rider1@123");

    // 4. unauthenticated
    for (const p of ["/demo/reset", "/demo/reset/me"]) assert.equal((await call(p, null, "POST")).status, 401);
    assert.equal((await call("/demo/status")).status, 401);
    // 3. wrong role
    assert.equal((await call("/demo/reset", rider, "POST")).status, 403);
    assert.equal((await call("/demo/reset/me", admin, "POST")).status, 403);
    console.log("PASS 401 without token, 403 for the wrong role");

    // 1. admin reset restores a predictable state
    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);
    const baseline = await counts({ isDemo: true });
    const invariants = async () => {
      for (const r of await Rider.find({ isDemo: true })) {
        const n = await Order.countDocuments({ rider: r._id, status: { $in: ACTIVE } });
        assert(n <= 2 && r.activeOrdersCount === n && r.isAvailable === n < 2, `rider counter ${r.phone}`);
      }
    };
    await Store.deleteOne({ isDemo: true, name: "BeRAM Sadar Store" });
    await Rider.updateMany({ isDemo: true }, { currentLocation: { lat: 0, lng: 0 }, isAvailable: false, activeOrdersCount: 2 });
    await Order.updateMany({ isDemo: true, status: "delivered" }, { status: "cancelled" });
    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);
    assert.equal(await Store.countDocuments({ isDemo: true }), 5);
    assert.equal(await Rider.countDocuments({ isDemo: true }), 11);
    assert.equal(J(await counts({ isDemo: true })), J(baseline));
    assert.equal(await Order.countDocuments({ isDemo: true }), 200);
    const r1 = await Rider.findOne({ isDemo: true, phone: "9000000001" });
    assert(Math.abs(r1.currentLocation.lat - 21.1478) < 1e-6);
    await invariants();
    console.log("PASS admin reset restores stores, riders, 200 orders, locations, counters");

    // 5. non-demo records stay untouched
    created.store = await Store.create({ name: "Reset Test Real Store", address: "x", location: { lat: 21.1, lng: 79 } });
    created.user = await User.create({ name: "Reset Test Rider", email: "reset-test-rider@example.com", password: "Test@12345", role: "rider" });
    created.rider = await Rider.create({ user: created.user._id, phone: "8888888888", currentLocation: { lat: 21.2, lng: 79.2 } });
    const demoStore = await Store.findOne({ isDemo: true });
    const placed = await call("/orders", admin, "POST", {
      store: demoStore._id, customerName: "Reset Test Customer", customerPhone: "8777777777",
      customerLocation: demoStore.location, orderAmount: 99,
    });
    created.order = placed.order._id;
    await call(`/orders/${created.order}/accept`, admin, "PATCH");
    const before = await nonDemo();
    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);
    assert.equal(await nonDemo(), before, "non-demo records changed");
    assert.equal(await Order.countDocuments({ isDemo: true }), 200);
    await invariants();
    console.log("PASS real stores, riders, users and orders unchanged; two-order limit still holds");

    // 2. rider resets only itself
    const a = await Rider.findOne({ isDemo: true, phone: "9000000001" });
    const b = await Rider.findOne({ isDemo: true, phone: "9000000002" });
    const aBefore = J(await counts({ isDemo: true, rider: a._id }));
    await Rider.updateMany({ _id: { $in: [a._id, b._id] } }, { currentLocation: { lat: 0, lng: 0 } });
    await Order.updateMany({ isDemo: true, rider: { $in: [a._id, b._id] }, status: "delivered" }, { status: "cancelled" });
    const bOrders = J(await Order.find({ rider: b._id }).sort("_id").lean());
    assert.equal((await call("/demo/reset/me", rider1, "POST")).status, 200);
    const aAfter = await Rider.findById(a._id);
    assert(Math.abs(aAfter.currentLocation.lat - 21.1478) < 1e-6, "own location restored");
    assert.equal(J(await counts({ isDemo: true, rider: a._id })), aBefore, "own orders restored");
    assert((await Rider.findById(b._id)).currentLocation.lat < 1, "other rider location untouched");
    assert.equal(J(await Order.find({ rider: b._id }).sort("_id").lean()), bOrders, "other rider orders untouched");
    const realRiderToken = await login("reset-test-rider@example.com", "Test@12345");
    assert.equal((await call("/demo/reset/me", realRiderToken, "POST")).status, 403);
    console.log("PASS rider reset affects only that rider; non-demo rider is refused");

    // clean up test records, then put demo data back
    await Order.deleteOne({ _id: created.order });
    await Rider.deleteOne({ _id: created.rider._id });
    await User.deleteOne({ _id: created.user._id });
    await Store.deleteOne({ _id: created.store._id });
    assert.equal((await call("/demo/reset", admin, "POST")).status, 200);
    server.kill();
    await sleep(1000);

    // 6. DEMO_MODE=false
    server = await startServer(false);
    assert.equal((await call("/demo/status", admin)).demoMode, false);
    assert.equal((await call("/demo/reset", admin, "POST")).status, 403);
    assert.equal((await call("/demo/reset/me", rider, "POST")).status, 403);
    console.log("PASS resets disabled when DEMO_MODE=false");
  } catch (e) {
    console.error("FAIL", e.message);
    process.exitCode = 1;
  } finally {
    server.kill();
    await mongoose.disconnect();
  }
})();
