const sequelize = require('../config/db');
const OrderItem = require('../models/OrderItem');
const Order = require('../models/Order');

const checkOrderItem = async () => {
    try {
        await sequelize.authenticate();
        console.log('✅ Connected to Database');

        // Manually define association for script context
        OrderItem.belongsTo(Order, { foreignKey: 'orderId', as: 'order' });

        const item = await OrderItem.findByPk(35, {
            include: [{ model: Order, as: 'order' }]
        });

        if (item) {
            console.log('Order Item #35:', JSON.stringify(item.toJSON(), null, 2));
        } else {
            console.log('Order Item #35 not found.');
        }

        process.exit(0);
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    }
};

checkOrderItem();
