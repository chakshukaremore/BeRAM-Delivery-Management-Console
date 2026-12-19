const Notification = require("../models/Notification");
const Order = require("../models/Order");
const Rider = require("../models/Rider");

const riderName = async (id) => (await Rider.findById(id).populate("user", "name"))?.user?.name || "A rider";
const orderLabel = async (id) => {
  const o = await Order.findById(id).populate("store", "name");
  return o ? `${o.customerName} (from ${o.store?.name || "store"})` : "an order";
};

// A failed notification must never break the order flow, so errors are only logged
const safe = (fn) => async (...args) => {
  try {
    await fn(...args);
  } catch (error) {
    console.error("Notification error:", error.message);
  }
};

const notifyAssigned = safe(async (orderId, riderId) =>
  Notification.create({
    type: "order_assigned",
    order: orderId,
    rider: riderId,
    message: `${await riderName(riderId)} was assigned the order for ${await orderLabel(orderId)}`,
  }));

const notifyDelivered = safe(async (orderId, riderId) =>
  Notification.create({
    type: "order_delivered",
    order: orderId,
    rider: riderId,
    message: `${await riderName(riderId)} delivered the order for ${await orderLabel(orderId)}`,
  }));

// reason: "manual" (cancelled by an admin) or "auto" (not accepted within 2 minutes)
const notifyCancelled = safe(async (orderId, reason) =>
  Notification.create({
    type: "order_cancelled",
    order: orderId,
    message: `Order for ${await orderLabel(orderId)} was ${reason === "auto" ? "automatically cancelled (not accepted in 2 minutes)" : "cancelled by an admin"}`,
  }));

const notifyAvailability = safe(async (riderId, available) =>
  Notification.create({
    type: available ? "rider_available" : "rider_unavailable",
    rider: riderId,
    message: `${await riderName(riderId)} is now ${available ? "available" : "busy (2 active orders)"}`,
  }));

module.exports = { notifyAssigned, notifyDelivered, notifyCancelled, notifyAvailability };
