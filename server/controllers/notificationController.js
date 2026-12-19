const Notification = require("../models/Notification");
const Rider = require("../models/Rider");

// Admins see every event; a rider sees only events about their own rider record
const getNotifications = async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === "rider") {
      const rider = await Rider.findOne({ user: req.user.id });
      if (!rider) return res.status(404).json({ message: "Rider profile not found" });
      filter = { rider: rider._id };
    }
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(30);
    res.json({ notifications });
  } catch (error) {
    console.error("Notifications error:", error.message);
    res.status(500).json({ message: "Server error while fetching notifications" });
  }
};

module.exports = { getNotifications };
