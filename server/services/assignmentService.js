const { notifyAssigned, notifyAvailability } = require("./notificationService");

const Order = require("../models/Order");
const Rider = require("../models/Rider");

// Calculate distance between two geographical locations (km)
const calculateDistance = (lat1, lng1, lat2, lng2) => {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;

  const earthRadius = 6371;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return earthRadius * c;
};

// Assign the nearest available rider to an accepted order
const assignNearestRider = async (orderId) => {
  const order = await Order.findById(orderId).populate("store");

  if (!order) {
    throw new Error("Order not found");
  }

  if (order.status !== "accepted" || order.rider) {
    throw new Error("Order is not eligible for rider assignment");
  }

  const storeLocation = order.store.location;

  // Find riders who can accept another order
  const riders = await Rider.find({
    isAvailable: true,
    activeOrdersCount: { $lt: 2 },
  });

  if (riders.length === 0) {
    return null;
  }

  // Sort riders by distance from the store
  riders.sort((a, b) => {
    const distanceA = calculateDistance(
      a.currentLocation.lat,
      a.currentLocation.lng,
      storeLocation.lat,
      storeLocation.lng
    );

    const distanceB = calculateDistance(
      b.currentLocation.lat,
      b.currentLocation.lng,
      storeLocation.lat,
      storeLocation.lng
    );

    return distanceA - distanceB;
  });

  // Atomically reserve the nearest available rider
  for (const rider of riders) {
    const reservedRider = await Rider.findOneAndUpdate(
      {
        _id: rider._id,
        isAvailable: true,
        activeOrdersCount: { $lt: 2 },
      },
      {
        $inc: { activeOrdersCount: 1 },
      },
      { returnDocument: "after" }
    );

    if (!reservedRider) {
      continue;
    }

    // Assign the reserved rider to the order
    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: orderId,
        status: "accepted",
        rider: null,
      },
      {
        $set: {
          rider: reservedRider._id,
          status: "rider_assigned",
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedOrder) {
      // Release the reservation if assignment failed
      await Rider.findByIdAndUpdate(rider._id, {
        $inc: { activeOrdersCount: -1 },
      });

      return null;
    }

    // Mark rider unavailable when they reach the two-order limit
    if (reservedRider.activeOrdersCount >= 2) {
      await Rider.findByIdAndUpdate(rider._id, {
        $set: { isAvailable: false },
      });
      notifyAvailability(rider._id, false);
    }

    notifyAssigned(updatedOrder._id, reservedRider._id);

    return {
      order: updatedOrder,
      rider: reservedRider,
    };
  }

  return null;
};

module.exports = {
  calculateDistance,
  assignNearestRider,
};
