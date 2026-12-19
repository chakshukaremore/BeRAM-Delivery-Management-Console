
const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Store = require("../models/Store");
const Rider = require("../models/Rider");

const { DEMO_STORES: stores, riderSpec } = require("../services/demoDataService");

const seedData = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected!");

    // Create stores
    for (const storeData of stores) {
      await Store.findOneAndUpdate(
        { name: storeData.name },
        { $set: { ...storeData, isDemo: true } },
        { upsert: true, new: true }
      );
    }

    console.log("5 stores created or updated!");

    // Create 10 rider users and their rider profiles
    for (let i = 1; i <= 10; i++) {
      const spec = riderSpec(i);
      const email = spec.email;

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
          $set: { isDemo: true },
          $setOnInsert: {
            phone: spec.phone,
            currentLocation: spec.location,
            isAvailable: true,
            activeOrdersCount: 0,
          },
        },
        { upsert: true, new: true }
      );

      console.log(`${email} ready!`);
    }

    // Give the README demo login (rider@beram.com) a Rider record
    const demo = await User.findOne({ email: "rider@beram.com" });
    if (demo) {
      await Rider.updateOne(
        { user: demo._id },
        { $set: { isDemo: true }, $setOnInsert: { phone: "9000000000", currentLocation: { lat: 21.146, lng: 79.088 } } },
        { upsert: true }
      );
    }

    console.log("Store and rider seeding completed!");
  } catch (error) {
    console.error("Seed error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

seedData();

