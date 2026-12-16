const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();

const mongoose = require("mongoose");
const User = require("../models/User");

const createDemoUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected!");

    const demoUsers = [
      {
        name: "Demo Admin",
        email: "admin@beram.com",
        password: "Admin@123",
        role: "admin",
      },
      {
        name: "Demo Rider",
        email: "rider@beram.com",
        password: "Rider@123",
        role: "rider",
      },
    ];

    for (const userData of demoUsers) {
      const existingUser = await User.findOne({
        email: userData.email,
      });

      if (existingUser) {
        console.log(`${userData.email} already exists.`);
        continue;
      }

      await User.create(userData);
      console.log(`${userData.email} created successfully!`);
    }
  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

createDemoUsers();

