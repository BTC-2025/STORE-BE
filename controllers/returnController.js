const Return = require("../models/Return");
const ReturnItem = require("../models/ReturnItems");
const Order = require("../models/Order");
const OrderItem = require("../models/OrderItem");
const Product = require("../models/Product");
const User = require("../models/User");


exports.createReturn = async (req, res) => {
  try {
    const { orderId, userId, orderItemId, reason } = req.body;

    if (!orderId || !userId || !orderItemId) {
      return res.status(400).json({ error: "orderId, userId, and orderItemId are required" });
    }

    // 1️⃣ Validate orderItem exists
    const orderItem = await OrderItem.findByPk(orderItemId);
    if (!orderItem) {
      return res.status(404).json({ error: "Order item not found" });
    }
    const order = await Order.findByPk(orderId);
    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    // 2️⃣ Create return request
    const returnReq = await Return.create({ orderId, userId, reason, orderItemId });

    // 3️⃣ Create return item linked to return
    const returnItem = await ReturnItem.create({
      returnId: returnReq.id,
      orderItemId,
      status: "Pending"
    });

    res.status(201).json({
      message: "Return request created successfully",
      return: returnReq,
      item: returnItem
    });
  } catch (error) {
    console.log(req.body);
    console.error("Create Return Error:", error);
    res.status(500).json({ error: error.message });
  }
};


// 2️⃣ Get All Returns (Admin/User)
exports.getReturnsById = async (req, res) => {
  try {
    const { userId } = req.query;

    const whereCondition = userId ? { userId } : {};

    const returns = await Return.findAll({
      where: whereCondition
    });

    res.json(returns);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

exports.getAllReturn = async (req, res) => {
  try {
    const returns = await Return.findAll({
      include: [
        {
          model: OrderItem,
          as: "orderItem",
          include: [
            { model: Product, as: "product" },
            { model: Order, as: "order" }
          ]
        },
        {
          model: User,
          as: "user",
          attributes: ["name", "email"]
        }
      ],
      order: [["createdAt", "DESC"]]
    });
    res.json({ data: returns });
  } catch (err) {
    console.error("GetAllReturn Error:", err);
    res.status(500).json({ error: "Failed to fetch returns" });
  }
};
const sendEmail = require("../utils/sendEmail");

// 3️⃣ Update Return Status (Seller/Admin)
exports.updateReturnStatus = async (req, res) => {
  try {
    const { id } = req.params;   // returnId
    const { status, sellerComment } = req.body; // Pending, Approved, Rejected, Completed

    const returnReq = await Return.findByPk(id, {
      include: [
        {
          model: User,
          as: "user",
          attributes: ["email", "name"]
        },
        {
          model: OrderItem,
          as: "orderItem",
          include: [
            { model: Product, as: "product" },
            { model: Order, as: "order" }
          ]
        }
      ]
    });

    if (!returnReq) {
      return res.status(404).json({ error: "Return request not found" });
    }

    const oldStatus = returnReq.status;

    // 🆕 Process Actual Refund if status is being changed to "Refund Initiated"
    if (status === "Refund Initiated" && oldStatus !== "Refund Initiated") {
      try {
        const order = returnReq.orderItem?.order;
        if (order && order.paymentMethod === "Cashfree" && order.paymentReference) {
          const paymentController = require("./paymentController");

          // 🆕 Use Order Final Amount for Refund (as displayed in My Orders)
          const refundAmount = order.finalAmount;

          console.log(`Triggering Cashfree Refund for Order ${order.id}. Amount: ${refundAmount}`);
          const refundResult = await paymentController.processRefund(order.paymentReference, refundAmount);

          if (refundResult.success) {
            order.refundId = refundResult.refundId;
            order.paymentStatus = "Refund Initiated";
            await order.save();
            console.log(`Refund successful for Return ID ${id}. Refund ID: ${refundResult.refundId}`);
          } else {
            return res.status(400).json({ error: "Refund failed at payment gateway" });
          }
        } else {
          console.log(`Skipping Cashfree API call: Payment Method is ${order?.paymentMethod || 'Unknown'}`);
          // If not Cashfree, we might still want to initiate refund manually, so we continue
        }
      } catch (refundError) {
        console.error("Cashfree Refund Integration Error:", refundError.message);
        return res.status(500).json({ error: `Cashfree Refund Failed: ${refundError.message}` });
      }
    }

    returnReq.status = status;
    if (sellerComment) {
      returnReq.sellerComment = sellerComment;
    }

    await returnReq.save();

    // Send Email Notification if status changed to Approved or Rejected or Refund Initiated
    if ((status === "Approved" || status === "Rejected" || status === "Refund Initiated") && oldStatus !== status) {
      const userEmail = returnReq.user?.email;
      if (userEmail) {
        const productName = returnReq.orderItem?.product?.name || "your item";
        const subject = `Update on your Return Request for ${productName}`;
        let statusMsg = status.toLowerCase();
        if (status === "Refund Initiated") statusMsg = "processed for refund";

        const message = `Hello ${returnReq.user.name},\n\n` +
          `Your return request for "${productName}" (Return ID: #${id}) has been ${statusMsg}.\n\n` +
          `${status === "Refund Initiated" ? "The refund has been initiated to your original payment method.\n\n" : ""}` +
          `${sellerComment ? `Seller Comment: ${sellerComment}\n\n` : ""}` +
          `You can view more details in your account under "My Orders".\n\n` +
          `Thank you for shopping with us!`;

        try {
          await sendEmail(userEmail, subject, message);
        } catch (mailError) {
          console.error("Failed to send return status email:", mailError);
        }
      }
    }

    res.json({ message: "Return status updated", return: returnReq });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
// 4️⃣ Get Returns by Seller ID
exports.getReturnsBySeller = async (req, res) => {
  try {
    const { sellerId } = req.params;

    const returns = await Return.findAll({
      include: [
        {
          model: OrderItem,
          as: "orderItem", // Assuming alias is 'orderItem' from server.js
          required: true,
          include: [
            {
              model: Product,
              as: "product", // Assuming alias is 'product' from server.js
              where: { sellerId },
              required: true
            },
            {
              model: Order,
              as: "order",
              attributes: ['id', 'createdAt']
            }
          ]
        },
        {
          model: User,
          as: "user",
          attributes: ["id", "name", "email", "phoneNumber"]
        }
      ],
      order: [["id", "DESC"]]
    });

    res.json({ returnItems: returns });
  } catch (error) {
    console.error("Error fetching seller returns:", error);
    res.status(500).json({ error: "Failed to fetch seller returns" });
  }
};
