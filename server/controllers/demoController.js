const Rider = require("../models/Rider");
const { resetDemoData, resetDemoRider } = require("../services/demoDataService");

const demoEnabled = () => process.env.DEMO_MODE === "true";

// Blocks every reset route unless DEMO_MODE=true is set on the server
const demoOnly = (req, res, next) =>
  demoEnabled() ? next() : res.status(403).json({ message: "Demo reset is disabled (DEMO_MODE is not true)" });

const getStatus = (req, res) => res.json({ demoMode: demoEnabled() });

const fail = (res, error) => {
  const code = { RESET_BUSY: 409, NO_DEMO: 409, NOT_DEMO: 403 }[error.code] || 500;
  if (code === 500) console.error("Demo reset error:", error.message);
  return res.status(code).json({ message: code === 500 ? "Server error during demo reset" : error.message });
};

const resetAll = async (req, res) => {
  try {
    const summary = await resetDemoData();
    res.json({ message: "Demo data restored", summary });
  } catch (error) {
    fail(res, error);
  }
};

const resetMine = async (req, res) => {
  try {
    const rider = await Rider.findOne({ user: req.user.id });
    if (!rider) return res.status(404).json({ message: "Rider profile not found" });
    const summary = await resetDemoRider(rider);
    res.json({ message: "Your demo account was restored", summary });
  } catch (error) {
    fail(res, error);
  }
};

module.exports = { demoOnly, getStatus, resetAll, resetMine };
