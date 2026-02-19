const sequelize = require('../config/db');
const Order = require('../models/Order');

const checkOrder = async () => {
    try {
        await sequelize.authenticate();
        console.log('✅ Connected to Database');

        const order = await Order.findOne({
            where: { id: 35 },
            // attributes: ['id', 'finalAmount', 'totalAmount', 'taxAmount', 'deliveryCharge']
        });

        if (order) {
            console.log('Latest Order:', JSON.stringify(order.toJSON(), null, 2));
        } else {
            console.log('No orders found.');
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

checkOrder();
