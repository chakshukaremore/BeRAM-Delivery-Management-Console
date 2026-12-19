const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const riderRoutes = require("./routes/riderRoutes");
const { protect, authorize } = require("./middleware/authMiddleware");
const Store = require("./models/Store");
const Rider = require("./models/Rider");
const startAutoCancelJob = require("./jobs/autoCancelOrders");
const startRiderSimulation = require("./jobs/riderSimulation");

require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.get("/api/notifications", protect, require("./controllers/notificationController").getNotifications);
app.use("/api/demo", require("./routes/demoRoutes"));
// Admin-only lookup lists used by the dashboard
const adminOnly = [protect, authorize("admin")];
app.get("/api/analytics", adminOnly, require("./controllers/analyticsController").getAnalytics);
app.get("/api/stores", adminOnly, async (req, res) => {
  res.json({ stores: await Store.find({ isActive: true }).sort("name") });
});
app.get("/api/riders", adminOnly, async (req, res) => {
  res.json({ riders: await Rider.find().populate("user", "name email") });
});

// "/api/riders" is kept as an alias so older requests still work
app.use(["/api/rider", "/api/riders"], riderRoutes);

// Backend health check
app.get("/", (req, res) => {
  res.send("BeRAM Delivery Management Backend is running!");
});

const PORT = process.env.PORT || 5000;


mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("MongoDB connected successfully!");

    // Start automatic order cancellation
    startAutoCancelJob();
    // Start server-side rider movement
    startRiderSimulation();
    
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
  });
