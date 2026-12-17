
const Order = require("../models/Order");
const Rider = require("../models/Rider");
const { calculateDistance } = require("../services/assignmentService");

// Move a rider gradually towards a target location
const moveTowards = (current, target, maxStepKm = 0.02) => {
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
    isRunning = true;

    try {
      const activeOrders = await Order.find({
        status: { $in: ["rider_assigned", "picked_up"] },
      }).populate("store");

      for (const order of activeOrders) {
        const rider = await Rider.findById(order.rider);

        if (!rider) continue;

        const target =
          order.status === "rider_assigned"
            ? order.store.location
            : order.customerLocation;

        const movement = moveTowards(rider.currentLocation, target);

        await Rider.findByIdAndUpdate(rider._id, {
          $set: { currentLocation: movement.location },
        });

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
            }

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
