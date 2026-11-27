const express = require("express");
const router = express.Router();
const { createOrder, verifyPayment, handleWebhook } = require("../controllers/paymentController");
const { protect } = require("../middlewares/authMiddleware");

// Public webhook route (verified via HMAC signature in controller)
router.post("/webhook", handleWebhook);

// Protected candidate routes
router.use(protect);

router.post("/create-order", createOrder);
router.post("/verify", verifyPayment);

module.exports = router;
