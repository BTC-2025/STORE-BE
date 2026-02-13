const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");

const Coupon = sequelize.define("Coupon", {
    code: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },
    discountPercentage: {
        type: DataTypes.INTEGER,
        validate: { min: 0, max: 100 }
    },
    discountAmount: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    minPurchaseAmount: {
        type: DataTypes.FLOAT,
        defaultValue: 0
    },
    expiryDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    }
});

module.exports = Coupon;
