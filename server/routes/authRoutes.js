const express = require("express");
// console.log("AUTH ROUTES FILE LOADED");

const router = express.Router();

const { login } = require("../controllers/authController");

// Admin and Rider login
// router.post("/login", login);
// router.post("/login", (req, res, next) => {
//   console.log("LOGIN ROUTE HIT");
//   next();
// }, login);
router.post("/login", login);
module.exports = router;
