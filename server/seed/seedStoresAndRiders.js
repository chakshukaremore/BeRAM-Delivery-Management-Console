
const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Store = require("../models/Store");
const Rider = require("../models/Rider");

const stores = [
  {
    name: "BeRAM Central Store",
    address: "Sitabuldi, Nagpur",
    location: { lat: 21.1458, lng: 79.0882 },
  },
  {
    name: "BeRAM Dharampeth Store",
    address: "Dharampeth, Nagpur",
    location: { lat: 21.1431, lng: 79.0585 },
  },
  {
    name: "BeRAM Manish Nagar Store",
    address: "Manish Nagar, Nagpur",
    location: { lat: 21.0918, lng: 79.0615 },
  },
  {
    name: "BeRAM Sadar Store",
    address: "Sadar, Nagpur",
    location: { lat: 21.1637, lng: 79.0805 },
  },
  {
    name: "BeRAM Pratap Nagar Store",
    address: "Pratap Nagar, Nagpur",
    location: { lat: 21.1135, lng: 79.0625 },
  },
];

const seedData = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected!");

    // Create stores
    for (const storeData of stores) {
      await Store.findOneAndUpdate(
        { name: storeData.name },
        { $set: storeData },
        { upsert: true, new: true }
      );
    }

    console.log("5 stores created or updated!");

    // Create 10 rider users and their rider profiles
    for (let i = 1; i <= 10; i++) {
      const email = `rider${i}@beram.com`;

      let user = await User.findOne({ email });

      if (!user) {
        user = await User.create({
          name: `Demo Rider ${i}`,
          email,
          password: `Rider${i}@123`,
          role: "rider",
        });
      }

      await Rider.findOneAndUpdate(
        { user: user._id },
        {
          $set: {
            phone: `900000000${i}`,
            currentLocation: {
              lat: 21.1458 + i * 0.002,
              lng: 79.0882 + i * 0.002,
            },
            isAvailable: true,
            activeOrdersCount: 0,
          },
        },
        { upsert: true, new: true }
      );

      console.log(`${email} ready!`);
    }

    console.log("Store and rider seeding completed!");
  } catch (error) {
    console.error("Seed error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

seedData();

