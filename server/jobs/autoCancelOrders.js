const { notifyCancelled } = require("../services/notificationService");
const { isResetting } = require("../services/demoDataService");

const Order = require("../models/Order");

// Automatically cancel orders that remain unaccepted for 2 minutes
const startAutoCancelJob = () => {
  console.log("Auto-cancellation job started!");

  setInterval(async () => {
    if (isResetting()) return; // a demo reset is running
    try {
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

      const stale = await Order.find({ status: "placed", createdAt: { $lte: twoMinutesAgo } }).select("_id");
      let cancelled = 0;

      for (const { _id } of stale) {
        // the status check makes sure an order accepted a moment ago is not cancelled
        const order = await Order.findOneAndUpdate({ _id, status: "placed" }, { $set: { status: "cancelled" } });
        if (order) {
          cancelled++;
          notifyCancelled(_id, "auto");
        }
      }

      if (cancelled > 0) {
        console.log(`${cancelled} unaccepted order(s) automatically cancelled.`);
      }
    } catch (error) {
      console.error("Auto-cancellation error:", error.message);
    }
  }, 10000);
};

module.exports = startAutoCancelJob;
