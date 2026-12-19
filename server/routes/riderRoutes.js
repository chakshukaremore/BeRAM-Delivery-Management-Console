
const express = require("express");
const router = express.Router();

const { getMyRiderData } = require("../controllers/riderController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Only authenticated riders can access these routes
router.use(protect, authorize("rider"));

// Get logged-in rider's own data and orders
router.get("/me", getMyRiderData);

module.exports = router;
