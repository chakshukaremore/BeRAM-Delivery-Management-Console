const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const startAutoCancelJob = require("./jobs/autoCancelOrders");
const startRiderSimulation = require("./jobs/riderSimulation");

require("dotenv").config();

const app = express();

app.use(cors());
app.use(express.json());

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);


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
