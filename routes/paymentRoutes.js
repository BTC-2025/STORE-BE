const express = require("express");
const { createPaymentOrder, verifyPayment } = require("../controllers/paymentController");
const router = express.Router();

router.post("/create", createPaymentOrder);
router.post("/verify/:orderId", verifyPayment);

module.exports = router;
