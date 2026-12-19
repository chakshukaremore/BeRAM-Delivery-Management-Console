
const Rider = require("../models/Rider");
const Order = require("../models/Order");

// Get the logged-in rider's profile and assigned orders
const getMyRiderData = async (req, res) => {
  try {
    const rider = await Rider.findOne({ user: req.user.id }).populate(
      "user",
      "name email"
    );

    if (!rider) {
      return res.status(404).json({
        message: "Rider profile not found",
      });
    }

    const orders = await Order.find({
      rider: rider._id,
      status: { $in: ["rider_assigned", "picked_up", "delivered"] },
    })
      .populate("store", "name address location")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      rider,
      orders,
    });
  } catch (error) {
    console.error("Rider data error:", error.message);
    return res.status(500).json({
      message: "Server error while fetching rider data",
    });
  }
};

module.exports = { getMyRiderData };
