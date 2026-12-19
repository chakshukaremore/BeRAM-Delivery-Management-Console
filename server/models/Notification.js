const mongoose = require("mongoose");

// One row per real backend event (assignment, delivery, cancellation, availability change)
const notificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["order_assigned", "order_delivered", "order_cancelled", "rider_unavailable", "rider_available"],
      required: true,
    },
    message: { type: String, required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    rider: { type: mongoose.Schema.Types.ObjectId, ref: "Rider", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Keep the collection small: events expire after 7 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

module.exports = mongoose.model("Notification", notificationSchema);
