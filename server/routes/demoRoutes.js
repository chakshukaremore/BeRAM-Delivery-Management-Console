const express = require("express");
const router = express.Router();
const { demoOnly, getStatus, resetAll, resetMine } = require("../controllers/demoController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Every route needs a valid JWT; resets also need the right role and DEMO_MODE=true
router.get("/status", protect, getStatus);
router.post("/reset", protect, authorize("admin"), demoOnly, resetAll);
router.post("/reset/me", protect, authorize("rider"), demoOnly, resetMine);

module.exports = router;
