const { Cashfree, CFEnvironment } = require("cashfree-pg");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem"); // Added OrderItem
const Product = require("../models/Product");     // Added Product
const User = require("../models/User");
const Address = require("../models/Address");     // Added Address
require("dotenv").config();

// Initialize Cashfree Instance
const cashfree = new Cashfree(
    CFEnvironment.SANDBOX,
    process.env.CASHFREE_APP_ID,
    process.env.CASHFREE_SECRET_KEY
);

exports.createPaymentOrder = async (req, res) => {
    try {
        // Accept raw order details instead of orderId
        const { userId, productId, quantity, totalAmount, finalAmount, discount, addressId, couponCode, taxAmount, deliveryCharge } = req.body;

        const user = await User.findByPk(userId);
        if (!user) return res.status(404).json({ error: "User not found" });

        const expiryDate = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry
        const dateString = expiryDate.toISOString();

        const orderId = `ORD_TEMP_${userId}_${Date.now()}`; // Temporary ID for Cashfree

        const request = {
            order_amount: finalAmount, // Use final amount
            order_currency: "INR",
            order_id: orderId,
            customer_details: {
                customer_id: `USER_${userId}`,
                customer_phone: user.phoneNumber || "9999999999",
                customer_name: user.name || "Customer",
                customer_email: user.email || "test@example.com"
            },
            order_meta: {
                return_url: `${process.env.FRONTEND_URL || "http://localhost:3000"}/payment/status?order_id={order_id}`,
            },
            order_tags: {
                userId: String(userId),
                productId: String(productId),
                quantity: String(quantity),
                addressId: String(addressId),
                couponCode: String(couponCode || ""),
                discount: String(discount),
                totalAmount: String(totalAmount),
                taxAmount: String(taxAmount || 0),
                deliveryCharge: String(deliveryCharge || 0)
            },
            order_expiry_time: dateString
        };

        console.log("Initiating Cashfree Payment for Temp Order:", orderId);

        try {
            const response = await cashfree.PGCreateOrder(request);
            console.log("Cashfree Response:", response.data);
            res.json(response.data);
        } catch (apiError) {
            console.error("Cashfree API Error:", apiError.response ? apiError.response.data : apiError.message);
            throw apiError;
        }

    } catch (error) {
        console.error("Error creating payment order:", error.response ? error.response.data : error.message);
        res.status(500).json({ error: "Payment initiation failed", details: error.response ? error.response.data : error.message });
    }
};

exports.verifyPayment = async (req, res) => {
    try {
        const { orderId } = req.params; // Cashfree Order ID

        const response = await cashfree.PGOrderFetchPayments(orderId);
        const transactions = response.data;
        const successfulTransaction = transactions.find(t => t.payment_status === "SUCCESS");

        if (successfulTransaction) {
            // ✅ Check if order already exists to prevent duplicates
            const existingOrder = await Order.findOne({ where: { paymentReference: orderId } });
            if (existingOrder) {
                console.log("Order already exists for Payment Ref:", orderId);
                return res.json({ status: "SUCCESS", message: "Order already verified", orderId: existingOrder.id });
            }

            // 1. Fetch Order Data from Cashfree to get Tags
            const orderDetailsResponse = await cashfree.PGFetchOrder(orderId);
            const tags = orderDetailsResponse.data.order_tags;

            // 2. Reconstruct Data
            const userId = tags.userId;
            const productId = tags.productId;
            const quantity = Number(tags.quantity);
            const addressId = tags.addressId;
            const discount = Number(tags.discount);
            const totalAmount = Number(tags.totalAmount);
            const taxAmount = Number(tags.taxAmount || 0);
            const deliveryCharge = Number(tags.deliveryCharge || 0);
            const finalAmount = orderDetailsResponse.data.order_amount; // Trusted amount from Cashfree

            // 3. Fetch Shipping Address
            const address = await Address.findByPk(addressId);
            const shippingAddress = address ? address.toJSON() : {};

            // 4. Create Order in DB
            const order = await Order.create({
                userId,
                totalAmount,
                discount,
                taxAmount,
                deliveryCharge,
                finalAmount,
                paymentStatus: "Paid",
                paymentMethod: "Cashfree", // Map all online payments to Schema Enum 'Cashfree'
                paymentReference: orderId, // Store Cashfree Order ID
                shippingAddress
            });

            // 5. Create OrderItem
            const product = await Product.findByPk(productId);
            const discountedPrice = product ? (product.price * (1 - (product.discount || 0) / 100)) : 0;

            await OrderItem.create({
                orderId: order.id,
                productId,
                quantity,
                price: discountedPrice,
                totalPrice: discountedPrice * quantity
            });

            // 6. Update Stock
            if (product) {
                product.stock -= quantity;
                await product.save();
            }

            return res.json({ status: "SUCCESS", message: "Payment validated and Order Created", orderId: order.id });
        } else {
            return res.json({ status: "PENDING", message: "Payment verification pending or failed" });
        }

    } catch (error) {
        // ✅ Handle Race Condition (Duplicate Entry)
        if (error.name === 'SequelizeUniqueConstraintError') {
            console.log("⚠️ Race condition detected: Order already created for Ref:", req.params.orderId);
            const existingOrder = await Order.findOne({ where: { paymentReference: req.params.orderId } });
            if (existingOrder) {
                return res.json({ status: "SUCCESS", message: "Order already verified (Race Condition Handled)", orderId: existingOrder.id });
            }
        }

        console.error("Error verifying payment:", error.response ? error.response.data : error.message);
        res.status(500).json({ error: "Payment verification failed" });
    }
};

/**
 * Process Refund for Cashfree Payment
 * @param {string} paymentReference - Cashfree Order ID
 * @param {number} refundAmount - Amount to refund
 * @returns {Promise<object>} - Refund details including refundId
 */
exports.processRefund = async (paymentReference, refundAmount) => {
    try {
        console.log(`Initiating refund for Order: ${paymentReference}, Amount: ${refundAmount}`);

        // Generate unique refund ID
        const refundId = `REFUND_${paymentReference}_${Date.now()}`;

        // Prepare refund request
        const refundRequest = {
            refund_amount: refundAmount,
            refund_id: refundId,
            refund_note: "Order cancelled by customer"
        };

        // Call Cashfree Refund API
        const response = await cashfree.PGOrderCreateRefund(paymentReference, refundRequest);

        console.log("Cashfree Refund Response:", response.data);

        return {
            success: true,
            refundId: response.data.cf_refund_id || refundId,
            refundStatus: response.data.refund_status,
            refundAmount: response.data.refund_amount,
            cashfreeResponse: response.data
        };

    } catch (error) {
        console.error("Cashfree Refund Error:", error.response ? error.response.data : error.message);
        throw new Error(`Refund failed: ${error.response ? error.response.data.message : error.message}`);
    }
};

