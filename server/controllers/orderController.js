const { notifyCancelled } = require("../services/notificationService");
const Order = require("../models/Order");
const Store = require("../models/Store");
const { assignNearestRider } = require("../services/assignmentService");

// Create a new order (Admin only)
const createOrder = async (req, res) => {
  try {
    const {
      store,
      customerName,
      customerPhone,
      customerLocation,
      orderAmount,
    } = req.body;

    // Validate required fields
    if (
      !store ||
      !customerName ||
      !customerPhone ||
      !customerLocation ||
      orderAmount === undefined
    ) {
      return res.status(400).json({
        message: "All order fields are required",
      });
    }

    // Validate customer location
    const { lat, lng } = customerLocation;

    if (
      typeof lat !== "number" ||
      typeof lng !== "number" ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return res.status(400).json({
        message: "Invalid customer location coordinates",
      });
    }

    // Validate order amount
    if (
      typeof orderAmount !== "number" ||
      !Number.isFinite(orderAmount) ||
      orderAmount <= 0
    ) {
      return res.status(400).json({
        message: "Order amount must be a positive number",
      });
    }

    // Check whether the store exists and is active
    const existingStore = await Store.findOne({
      _id: store,
      isActive: true,
    });

    if (!existingStore) {
      return res.status(404).json({
        message: "Store not found or inactive",
      });
    }

    // Create order with default status: placed
    const order = await Order.create({
      store,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerLocation,
      orderAmount,
      status: "placed",
    });

    return res.status(201).json({
      message: "Order created successfully",
      order,
    });
  } catch (error) {
    console.error("Create order error:", error.message);

    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid order data",
      });
    }

    return res.status(500).json({
      message: "Server error while creating order",
    });
  }
};

// Get all orders (Admin only)
const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("store", "name address location")
      .populate({
        path: "rider",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error("Get orders error:", error.message);

    return res.status(500).json({
      message: "Server error while fetching orders",
    });
  }
};

// Get one order by ID (Admin only)
const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id)
      .populate("store", "name address location")
      .populate({
        path: "rider",
        populate: {
          path: "user",
          select: "name email",
        },
      });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    return res.status(200).json({ order });
  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({
        message: "Invalid order ID",
      });
    }

    return res.status(500).json({
      message: "Server error while fetching order",
    });
  }
};
// Accept an order and automatically assign the nearest rider
const acceptOrder = async (req, res) => {
  try {
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "placed",
        createdAt: { $gt: new Date(Date.now() - 2 * 60 * 1000) },
      },
      {
        $set: {
          status: "accepted",
          acceptedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    if (!order) {
      return res.status(400).json({
        message: "Order not found or cannot be accepted",
      });
    }

    const assignment = await assignNearestRider(order._id);

    if (!assignment) {
      return res.status(409).json({
        message: "Order accepted, but no available rider could be assigned",
        order,
      });
    }

    return res.status(200).json({
      message: "Order accepted and rider assigned successfully",
      order: assignment.order,
      rider: assignment.rider,
    });
  } catch (error) {
    console.error("Accept order error:", error.message);

    return res.status(500).json({
      message: "Server error while accepting order",
    });
  }
};

// Cancel an order (only placed or accepted orders)
const cancelOrder = async (req, res) => {
  try {
    const order = await Order.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ["placed", "accepted"] },
      },
      {
        $set: { status: "cancelled" },
      },
      { returnDocument: "after" }
    );

    if (!order) {
      return res.status(400).json({
        message: "Order not found or cannot be cancelled at this stage",
      });
    }

    notifyCancelled(order._id, "manual");

    return res.status(200).json({
      message: "Order cancelled successfully",
      order,
    });
  } catch (error) {
    console.error("Cancel order error:", error.message);

    return res.status(500).json({
      message: "Server error while cancelling order",
    });
  }
};

module.exports = {
  createOrder,
  getAllOrders,
  getOrderById,
  acceptOrder,
  cancelOrder,
};