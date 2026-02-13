const express = require("express");
const router = express.Router();
const Coupon = require("../models/Coupon");

// Verify Coupon
router.post("/verify", async (req, res) => {
    try {
        const { code, amount } = req.body;
        const coupon = await Coupon.findOne({ where: { code, isActive: true } });

        if (!coupon) return res.status(404).json({ valid: false, message: "Invalid Coupon Code" });

        // Check expiry
        if (new Date() > new Date(coupon.expiryDate)) {
            return res.status(400).json({ valid: false, message: "Coupon Expired" });
        }

        // Check min purchase
        if (amount < coupon.minPurchaseAmount) {
            return res.status(400).json({ valid: false, message: `Minimum purchase of ₹${coupon.minPurchaseAmount} required` });
        }

        let discount = 0;
        if (coupon.discountPercentage > 0) {
            discount = (amount * coupon.discountPercentage) / 100;
        } else {
            discount = coupon.discountAmount;
        }

        // Cap discount if needed? For now, no cap.

        res.json({
            valid: true,
            discount: parseFloat(discount.toFixed(2)),
            message: "Coupon Applied Successfully"
        });

    } catch (error) {
        res.status(500).json({ error: "Server error" });
    }
});

// Admin: Create Coupon
router.post("/create", async (req, res) => {
    try {
        const coupon = await Coupon.create(req.body);
        res.status(201).json(coupon);
    } catch (error) {
        res.status(500).json({ error: "Failed to create coupon" });
    }
});

module.exports = router;
