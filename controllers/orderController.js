const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Cart = require("../models/Cart");
const Product = require("../models/Product");

const Coupon = require("../models/Coupon");

// Helper to calculate discount
const getDiscount = async (amount, code) => {
  if (!code) return 0;
  const coupon = await Coupon.findOne({ where: { code, isActive: true } });
  if (!coupon) return 0;
  if (new Date() > new Date(coupon.expiryDate)) return 0;
  if (amount < coupon.minPurchaseAmount) return 0;

  return coupon.discountPercentage > 0
    ? (amount * coupon.discountPercentage) / 100
    : coupon.discountAmount;
};

// ✅ Create new Order from Cart
exports.createOrder = async (req, res) => {
  try {
    const { userId, paymentMethod, shippingAddress, couponCode } = req.body;

    // 1️⃣ Fetch user's cart
    const cartItems = await Cart.findAll({
      where: { userId },
      include: [{ model: Product, as: 'product' }]
    });

    if (!cartItems.length) {
      return res.status(400).json({ error: "Cart is empty" });
    }

    // 2️⃣ Calculate total and product-level discounts
    let originalTotalAmount = 0;
    let productDiscounts = 0;

    cartItems.forEach(item => {
      const originalItemPrice = item.product.price;
      const discountPercent = item.product.discount || 0;
      const discountPerUnit = originalItemPrice * (discountPercent / 100);

      originalTotalAmount += item.quantity * originalItemPrice;
      productDiscounts += item.quantity * discountPerUnit;
    });

    const subtotalAfterProductDiscount = originalTotalAmount - productDiscounts;

    // Calculate coupon discount on top of product discounts
    const couponDiscount = await getDiscount(subtotalAfterProductDiscount, couponCode);
    const taxableAmount = subtotalAfterProductDiscount - couponDiscount;

    const taxAmount = taxableAmount * 0.18; // 18% GST
    const deliveryCharge = taxableAmount > 500 ? 0 : 40;

    const finalAmount = taxableAmount + taxAmount + deliveryCharge;

    // 3️⃣ Create Order
    const order = await Order.create({
      userId,
      totalAmount: originalTotalAmount,
      discount: productDiscounts + couponDiscount,
      taxAmount,
      deliveryCharge,
      finalAmount,
      paymentMethod,
      shippingAddress
    });

    // 4️⃣ Create OrderItems
    for (const item of cartItems) {
      const discountedPrice = item.product.price * (1 - (item.product.discount || 0) / 100);
      await OrderItem.create({
        orderId: order.id,
        productId: item.productId,
        quantity: item.quantity,
        price: discountedPrice,
        totalPrice: item.quantity * discountedPrice
      });

      // reduce stock
      await Product.update(
        { stock: item.product.stock - item.quantity },
        { where: { id: item.productId } }
      );
    }

    // 5️⃣ Clear Cart
    await Cart.destroy({ where: { userId } });

    res.status(201).json({ message: "Order placed successfully", orderId: order.id });

  } catch (error) {
    console.error("Error creating order:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Get All Orders for a User
exports.getUserOrders = async (req, res) => {
  try {
    const { userId } = req.params;
    const orders = await Order.findAll({
      where: { userId },
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [
            { model: Product, as: 'product' },
            { model: require("../models/Return"), as: "returns" }
          ]
        }
      ],
      order: [['createdAt', 'DESC']]
    });

    // Lazy Refund Status Check
    const paymentController = require("./paymentController");
    const updatedOrders = await Promise.all(orders.map(async (order) => {
      if (order.paymentStatus === 'Refund Initiated' && order.refundId && order.paymentMethod === 'Cashfree') {
        try {
          const refundData = await paymentController.getRefundStatus(order.paymentReference, order.refundId);
          // Cashfree Refund Statuses: SUCCESS, PENDING, CANCELLED, FAILED
          if (refundData && refundData.refund_status === 'SUCCESS') {
            order.paymentStatus = 'Refunded';
            await order.save();
          } else if (refundData && refundData.refund_status === 'FAILED') {
            // Optionally handle failed
          }
        } catch (err) {
          console.error("Failed to check refund status for order:", order.id, err.message);
        }
      }
      return order;
    }));

    res.json(updatedOrders);
  } catch (error) {
    console.error("Error fetching user orders:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Get Single Order by ID
exports.getOrderById = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findByPk(orderId, {
      include: [
        {
          model: OrderItem,
          as: 'items',
          include: [{ model: Product, as: 'product' }]
        }
      ]
    });

    if (!order) return res.status(404).json({ error: "Order not found" });

    res.json(order);
  } catch (error) {
    console.error("Error fetching order:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Update Order Status (Admin)
exports.updateOrderStatus = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body; // Expecting paymentStatus or orderStatus

    const order = await Order.findByPk(orderId);
    if (!order) return res.status(404).json({ error: "Order not found" });

    if (status) order.paymentStatus = status; // Adjust based on schema if there's separate orderStatus
    await order.save();

    res.json({ message: "Order updated", order });
  } catch (error) {
    console.error("Error updating order:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Cancel Order
exports.cancelOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findByPk(orderId);

    if (!order) return res.status(404).json({ error: "Order not found" });

    // Automatic Refund for Cashfree Paid Orders
    if (order.paymentMethod === 'Cashfree' && order.paymentStatus === 'Paid') {
      try {
        const paymentController = require("./paymentController"); // Lazy require to avoid circular dependency issues if any
        const refundResult = await paymentController.processRefund(order.paymentReference, order.finalAmount);

        order.paymentStatus = 'Refund Initiated';
        order.refundId = refundResult.refundId;
        order.status = 'Cancelled'; // Ensure order status updates to Cancelled
        await order.save();

        return res.json({ message: "Order cancelled and refund initiated", order });
      } catch (refundError) {
        console.error("Automatic Refund Failed:", refundError);
        // Fallback: Cancel order but mark refund failed or manual
        // For now, we'll still cancel but warn user
        order.status = 'Cancelled';
        await order.save();
        return res.status(200).json({ message: "Order cancelled but automatic refund failed. Please contact support.", order });
      }
    }

    // Logic to restore stock could go here if needed
    order.status = 'Cancelled'; // Explicitly set status to Cancelled
    if (order.paymentStatus !== 'Paid') {
      order.paymentStatus = 'Failed'; // Or just leave as is if it was Pending
    } else if (order.paymentMethod !== 'Cashfree') {
      // If Paid but not Cashfree (e.g. dummy Online), manual refund needed
      // For now just keep Paid or switch to 'Refund Initiated' manual
    }

    await order.save();

    res.json({ message: "Order cancelled", order });
  } catch (error) {
    console.error("Error cancelling order:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Update Order Item Status
exports.updateOrderItemStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const orderItem = await OrderItem.findByPk(id);
    if (!orderItem) {
      return res.status(404).json({ error: "Order item not found" });
    }

    orderItem.status = status;
    await orderItem.save();

    res.json({ message: "Order item status updated successfully", orderItem });
  } catch (error) {
    console.error("Error updating order item status:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// ✅ Get Order Item by ID
exports.getOrderItemById = async (req, res) => {
  try {
    const { id } = req.params;
    const orderItem = await OrderItem.findByPk(id, {
      include: [
        {
          model: Product,
          as: 'product'
        },
        {
          model: Order,
          as: 'order',
          attributes: ["id", "totalAmount", "finalAmount", "taxAmount", "deliveryCharge", "discount", "createdAt", "userId", "status", "paymentStatus", "paymentMethod", "shippingAddress"],
          include: [
            {
              model: require("../models/User"),
              as: "user",
              attributes: ["id", "name", "email", "phoneNumber"]
            },
            {
              model: require("../models/Return"),
              as: "returns"
            }
          ]
        }
      ]
    });

    if (!orderItem) {
      return res.status(404).json({ error: "Order item not found" });
    }

    res.json(orderItem);
  } catch (error) {
    console.error("Error fetching order item:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

exports.buyNow = async (req, res) => {
  try {
    const { userId, productId, quantity, paymentMethod, shippingAddress, couponCode } = req.body;

    // ✅ Validate product
    const product = await Product.findByPk(productId);
    if (!product) {
      console.log("Product not found:", productId);
      return res.status(404).json({ error: "Product not found" });
    }

    if (product.stock < quantity) {
      console.log(`Stock insufficient: needed ${quantity}, has ${product.stock}`);
      return res.status(400).json({ error: "Not enough stock available" });
    }

    // ✅ Price calculation
    const productDiscountAmount = product.price * (product.discount / 100);
    const discountedUnitPrice = product.price - productDiscountAmount;
    const subtotal = discountedUnitPrice * quantity;

    // Apply coupon on discounted subtotal
    const couponDiscount = await getDiscount(subtotal, couponCode);
    const taxableAmount = subtotal - couponDiscount;

    const taxAmount = taxableAmount * 0.18; // 18% GST
    const deliveryCharge = taxableAmount > 500 ? 0 : 40;

    const finalAmount = taxableAmount + taxAmount + deliveryCharge;

    // 🔴 FOR ONLINE PAYMENT (Cashfree): DO NOT CREATE ORDER YET
    if (paymentMethod === "Cashfree" || paymentMethod === "Online") {
      return res.status(200).json({
        message: "Proceed to payment",
        tempOrder: {
          userId,
          productId,
          quantity,
          totalAmount: product.price * quantity, // Original total
          discount: productDiscountAmount * quantity + couponDiscount, // Combined discount
          taxAmount,
          deliveryCharge,
          finalAmount,
          paymentMethod,
          shippingAddress,
          couponCode,
          stock: product.stock
        }
      });
    }

    // ✅ FOR COD / WALLET: Create Order Immediately
    const order = await Order.create({
      userId,
      totalAmount: product.price * quantity,
      discount: productDiscountAmount * quantity + couponDiscount,
      taxAmount,
      deliveryCharge,
      finalAmount,
      paymentMethod,
      shippingAddress
    });

    // ✅ Create OrderItem
    await OrderItem.create({
      orderId: order.id,
      productId,
      quantity,
      price: discountedUnitPrice,
      totalPrice: subtotal
    });

    // ✅ Update product stock
    product.stock -= quantity;
    await product.save();

    res.status(201).json({ message: "Order placed successfully (Buy Now)", orderId: order.id });

  } catch (error) {
    console.error("Error in Buy Now order:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ✅ Get All Orders (Admin)
exports.getAllOrders = async (req, res) => {
  try {
    const orders = await Order.findAll({
      include: [
        { model: require("../models/User"), as: "user", attributes: ["name", "email", "phoneNumber"] },
        {
          model: OrderItem,
          as: "items",
          include: [{ model: Product, as: "product" }]
        }
      ],
      order: [["createdAt", "DESC"]]
    });
    res.status(200).json({ orders });
  } catch (error) {
    console.error("❌ Error fetching orders:", error);
    res.status(500).json({ error: "Failed to fetch orders" });
  }
};