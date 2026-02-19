const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Order = sequelize.define("Order", {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  userId: { // who placed the order
    type: DataTypes.INTEGER,
    allowNull: false
  },
  totalAmount: { // total price of the order
    type: DataTypes.FLOAT,
    allowNull: false
  },
  discount: { // discount if applied
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  finalAmount: { // total - discount + tax + delivery
    type: DataTypes.FLOAT,
    allowNull: false
  },
  taxAmount: {
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  deliveryCharge: {
    type: DataTypes.FLOAT,
    defaultValue: 0
  },
  status: {
    type: DataTypes.ENUM("Pending", "Processing", "Shipped", "Delivered", "Cancelled"),
    defaultValue: "Pending"
  },
  paymentStatus: {
    type: DataTypes.ENUM("Pending", "Paid", "Failed", "Refund Initiated", "Refunded"),
    defaultValue: "Pending"
  },
  paymentMethod: {
    type: DataTypes.ENUM("COD", "CreditCard", "UPI", "PayPal", "Cashfree"),
    defaultValue: "COD"
  },
  paymentReference: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true // Prevents duplicate orders for the same payment
  },
  refundId: {
    type: DataTypes.STRING,
    allowNull: true
  },
  shippingAddress: { type: DataTypes.JSONB, allowNull: true }, // store full address as JSON
  createdBy: { type: DataTypes.STRING, defaultValue: "User" }
}, {
  timestamps: true,
  tableName: "orders"
});

module.exports = Order;
