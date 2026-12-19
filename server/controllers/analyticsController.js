const Order = require("../models/Order");
const Rider = require("../models/Rider");

const ACTIVE = ["placed", "accepted", "rider_assigned", "picked_up"];

// Everything here is calculated from the orders collection
const getAnalytics = async (req, res) => {
  try {
    const rows = await Order.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]);
    const by = Object.fromEntries(rows.map((r) => [r._id, r.n]));
    const delivered = by.delivered || 0;
    const cancelled = by.cancelled || 0;
    const active = ACTIVE.reduce((sum, s) => sum + (by[s] || 0), 0);
    const finished = delivered + cancelled;

    const [overall] = await Order.aggregate([
      { $match: { status: "delivered", acceptedAt: { $ne: null }, deliveredAt: { $ne: null } } },
      { $group: { _id: null, avgMs: { $avg: { $subtract: ["$deliveredAt", "$acceptedAt"] } } } },
    ]);

    const perRider = await Order.aggregate([
      { $match: { rider: { $ne: null } } },
      {
        $group: {
          _id: "$rider",
          delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } },
          active: { $sum: { $cond: [{ $in: ["$status", ["rider_assigned", "picked_up"]] }, 1, 0] } },
          // average minutes from acceptance to delivery; $avg skips nulls
          avgMs: {
            $avg: {
              $cond: [
                { $and: [{ $eq: ["$status", "delivered"] }, { $ne: ["$acceptedAt", null] }, { $ne: ["$deliveredAt", null] }] },
                { $subtract: ["$deliveredAt", "$acceptedAt"] },
                null,
              ],
            },
          },
        },
      },
    ]);
    const stats = new Map(perRider.map((r) => [String(r._id), r]));

    const riders = (await Rider.find().populate("user", "name")).map((r) => {
      const s = stats.get(String(r._id));
      return {
        id: r._id,
        name: r.user?.name || "Rider",
        delivered: s?.delivered || 0,
        active: s?.active || 0,
        avgDeliveryMinutes: s?.avgMs ? Math.round((s.avgMs / 60000) * 10) / 10 : null,
        isAvailable: r.isAvailable,
      };
    });
    riders.sort((a, b) => b.delivered - a.delivered || a.name.localeCompare(b.name));

    res.json({
      totals: {
        total: rows.reduce((sum, r) => sum + r.n, 0),
        delivered,
        cancelled,
        active,
        // delivered / (delivered + cancelled); null until an order has finished
        avgDeliveryMinutes: overall ? Math.round((overall.avgMs / 60000) * 10) / 10 : null,
        successRate: finished ? Math.round((delivered / finished) * 1000) / 10 : null,
      },
      riders,
    });
  } catch (error) {
    console.error("Analytics error:", error.message);
    res.status(500).json({ message: "Server error while fetching analytics" });
  }
};

module.exports = { getAnalytics };
