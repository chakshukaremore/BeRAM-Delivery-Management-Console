
const mongoose = require("mongoose");

const riderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    phone: {
      type: String,
      required: true,
    },

    currentLocation: {
      lat: {
        type: Number,
        required: true,
      },
      lng: {
        type: Number,
        required: true,
      },
    },

    // True only for seeded demo records; the reset feature touches nothing else
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },

    locationUpdatedAt: {
      type: Date,
      default: null,
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },

    activeOrdersCount: {
      type: Number,
      default: 0,
      min: 0,
      max: 2,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Rider", riderSchema);
