
const express = require("express");
const router = express.Router();

const {
  createOrder,
  getAllOrders,
  getOrderById,
  acceptOrder,
  cancelOrder,
} = require("../controllers/orderController");

const { protect, authorize } = require("../middleware/authMiddleware");

// All order routes require Admin authentication
router.use(protect, authorize("admin"));

// Create an order
router.post("/", createOrder);

// Get all orders
router.get("/", getAllOrders);

// Accept an order and assign a rider
router.patch("/:id/accept", acceptOrder);

// Cancel an order
router.patch("/:id/cancel", cancelOrder);

// Get one order by ID
router.get("/:id", getOrderById);

module.exports = router;
