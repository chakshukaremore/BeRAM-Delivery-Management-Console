// End-to-end check against a running server: npm run seed, npm start, npm test
const assert = require("assert");
const BASE = process.env.API_URL || "http://localhost:5000/api";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(path, token, method = "GET", body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: token ? `Bearer ${token}` : "" },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}

(async () => {
  const login = async (email, password) => (await call("/auth/login", null, "POST", { email, password })).token;
  const admin = await login("admin@beram.com", "Admin@123");
  const rider = await login("rider@beram.com", "Rider@123");
  assert(admin && rider, "both logins");
  assert.equal((await call("/orders")).status, 401);
  assert.equal((await call("/orders", rider)).status, 403);
  assert.equal((await call("/rider/me", admin)).status, 403);
  assert.equal((await call("/rider/me", rider)).status, 200);
  console.log("PASS login and roles");

  const { stores } = await call("/stores", admin);
  const create = () => call("/orders", admin, "POST", {
    store: stores[0]._id, customerName: "Smoke Test", customerPhone: "9999999999",
    customerLocation: stores[0].location, orderAmount: 100,
  });

  const toCancel = (await create()).order;
  assert.equal((await call(`/orders/${toCancel._id}/cancel`, admin, "PATCH")).status, 200);
  assert.equal((await call(`/orders/${toCancel._id}/accept`, admin, "PATCH")).status, 400);
  console.log("PASS creation and manual cancel");

  const expiring = (await create()).order;
  const ids = [];
  for (let i = 0; i < 25; i++) {
    const { order } = await create();
    const res = await call(`/orders/${order._id}/accept`, admin, "PATCH");
    assert([200, 409].includes(res.status));
    ids.push(order._id);
  }
  const { riders } = await call("/riders", admin);
  assert(riders.every((r) => r.activeOrdersCount <= 2), "two-order limit");
  console.log("PASS accept, assign and two-order limit");

  console.log("Waiting for auto-cancel and deliveries...");
  await sleep(135000);
  assert.equal((await call(`/orders/${expiring._id}`, admin)).order.status, "cancelled");
  console.log("PASS auto-cancel");

  const { orders } = await call("/orders", admin);
  const delivered = orders.filter((o) => ids.includes(o._id) && o.status === "delivered").length;
  assert(delivered > 0, "some orders delivered");
  for (const r of (await call("/riders", admin)).riders) {
    const active = orders.filter((o) => o.rider?._id === r._id && ["rider_assigned", "picked_up"].includes(o.status));
    assert(active.length <= 2 && Math.abs(active.length - r.activeOrdersCount) <= 1, "counter matches orders");
  }
  console.log(`PASS movement and delivery (${delivered}/25 delivered), rider counters`);
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
