
const Order = require("../models/Order");

// Automatically cancel orders that remain unaccepted for 2 minutes
const startAutoCancelJob = () => {
  console.log("Auto-cancellation job started!");

  setInterval(async () => {
    try {
      const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);

      const result = await Order.updateMany(
        {
          status: "placed",
          createdAt: { $lte: twoMinutesAgo },
        },
        {
          $set: { status: "cancelled" },
        }
      );

      if (result.modifiedCount > 0) {
        console.log(`${result.modifiedCount} unaccepted order(s) automatically cancelled.`);
      }
    } catch (error) {
      console.error("Auto-cancellation error:", error.message);
    }
  }, 10000);
};

module.exports = startAutoCancelJob;
