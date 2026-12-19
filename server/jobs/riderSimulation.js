const { notifyDelivered, notifyAvailability } = require("../services/notificationService");
const { isResetting } = require("../services/demoDataService");

const Order = require("../models/Order");
const Rider = require("../models/Rider");
const { calculateDistance, assignNearestRider } = require("../services/assignmentService");

// Move a rider gradually towards a target location
const moveTowards = (current, target, maxStepKm = Number(process.env.SIM_STEP_KM) || 0.02) => {
  const distance = calculateDistance(
    current.lat,
    current.lng,
    target.lat,
    target.lng
  );

  if (distance <= maxStepKm) {
    return { location: { lat: target.lat, lng: target.lng }, reached: true };
  }

  const ratio = maxStepKm / distance;

  return {
    location: {
      lat: current.lat + (target.lat - current.lat) * ratio,
      lng: current.lng + (target.lng - current.lng) * ratio,
    },
    reached: false,
  };
};

// Start server-side rider movement
const startRiderSimulation = () => {
  console.log("Rider simulation started!");

  let isRunning = false;

  setInterval(async () => {
    if (isRunning) return;
    if (isResetting()) return; // a demo reset is running
    isRunning = true;

    try {
      // Retry accepted orders that had no free rider earlier
      const waiting = await Order.find({ status: "accepted", rider: null }).sort("acceptedAt");
      for (const order of waiting) {
        if (!(await assignNearestRider(order._id))) break;
      }

      const activeOrders = await Order.find({
        status: { $in: ["rider_assigned", "picked_up"] },
      })
        .sort({ status: 1, acceptedAt: 1 }) // "picked_up" sorts first
        .populate("store");

      // A rider drives to one target at a time, otherwise two orders pull them apart
      const current = new Map();
      for (const order of activeOrders) {
        const key = String(order.rider);
        if (!current.has(key)) current.set(key, order);
      }

      for (const order of current.values()) {
        const rider = await Rider.findById(order.rider);

        if (!rider) continue;

        const target =
          order.status === "rider_assigned"
            ? order.store.location
            : order.customerLocation;

        const movement = moveTowards(rider.currentLocation, target);

        const moved =
          movement.location.lat !== rider.currentLocation.lat ||
          movement.location.lng !== rider.currentLocation.lng;

        if (moved) {
          await Rider.findByIdAndUpdate(rider._id, {
            $set: { currentLocation: movement.location, locationUpdatedAt: new Date() },
          });
        }

        if (movement.reached && order.status === "rider_assigned") {
          await Order.findOneAndUpdate(
            { _id: order._id, status: "rider_assigned" },
            {
              $set: {
                status: "picked_up",
                pickedUpAt: new Date(),
              },
            }
          );

          console.log(`Order ${order._id} picked up!`);
        } else if (movement.reached && order.status === "picked_up") {
          const deliveredOrder = await Order.findOneAndUpdate(
            { _id: order._id, status: "picked_up" },
            {
              $set: {
                status: "delivered",
                deliveredAt: new Date(),
              },
            }
          );

          if (deliveredOrder) {
            const updatedRider = await Rider.findOneAndUpdate(
              { _id: rider._id, activeOrdersCount: { $gt: 0 } },
              { $inc: { activeOrdersCount: -1 } },
              { returnDocument: "after" }
            );

            if (updatedRider && updatedRider.activeOrdersCount < 2) {
              await Rider.findByIdAndUpdate(rider._id, {
                $set: { isAvailable: true },
              });
              // `rider` was loaded before this step, so this is a real busy -> available change
              if (!rider.isAvailable) notifyAvailability(rider._id, true);
            }

            notifyDelivered(order._id, rider._id);

            console.log(`Order ${order._id} delivered!`);
          }
        }
      }
    } catch (error) {
      console.error("Rider simulation error:", error.message);
    } finally {
      isRunning = false;
    }
  }, 1000);
};

module.exports = startRiderSimulation;
