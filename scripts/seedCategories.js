const sequelize = require('../config/db');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');

const CATEGORY_DATA = [
    {
        id: 1,
        name: "Fashion",
        icon: "fa-shirt",
        subcategories: ["Men's Clothing", "Women's Clothing", "Kids' Clothing", "Ethnic / Traditional", "Activewear & Sportswear", "Sleepwear & Loungewear", "Underwear & Socks", "Occasion / Style"]
    },
    {
        id: 2,
        name: "Electronics",
        icon: "fa-microchip",
        subcategories: ["Mobiles & Accessories", "Laptops & Accessories", "Computers & Components", "Audio & Wearables", "Cameras & Photography", "TVs & Home Entertainment", "Gaming", "Home Appliances", "Networking & Smart Devices", "Electronic Accessories"]
    },
    {
        id: 3,
        name: "Groceries",
        icon: "fa-cart-shopping",
        subcategories: ["Fruits & Vegetables", "Dairy & Eggs", "Bakery & Breads", "Snacks & Beverages", "Packaged & Canned Foods", "Spices & Condiments", "Rice, Grains & Pulses", "Oils & Ghee", "Frozen Foods", "Household Essentials"]
    },
    {
        id: 4,
        name: "Home & Kitchen",
        icon: "fa-house",
        subcategories: ["Kitchen & Dining", "Cookware & Bakeware", "Home Appliances", "Bedding & Bath", "Home Décor", "Lighting & Lamps", "Storage & Organization", "Cleaning Supplies", "Tools & Home Improvement", "Garden & Outdoor"]
    },
    {
        id: 5,
        name: "Sports & Fitness",
        icon: "fa-dumbbell",
        subcategories: ["Exercise", "Outdoor", "Team Sports", "Water Sports"]
    },
    {
        id: 6,
        name: "Books",
        icon: "fa-book",
        subcategories: ["Fiction", "Non-Fiction", "Children's Book", "Educational & Academic", "Comics & Graphic Novels", "Biographies & Memoirs", "Self-Help & Motivation", "Religion & Spirituality", "Cookbooks & Food Writing", "Travel & Adventure"]
    },
    {
        id: 7,
        name: "Accessories",
        icon: "fa-gem",
        subcategories: ["Bags & Wallets", "Belts", "Hats & Caps", "Sunglasses & Eyewear", "Watches", "Jewelry & Ornaments", "Scarves & Shawls", "Hair Accessories", "Gloves", "Travel Accessories"]
    },
    {
        id: 8,
        name: "Furniture",
        icon: "fa-couch",
        subcategories: ["Living Room Furniture", "Bedroom Furniture", "Dining Room Furniture", "Office Furniture", "Outdoor Furniture", "Storage Furniture", "Kid's Furniture", "Entryway & Hallway Furniture"]
    },
    {
        id: 9,
        name: "Toys",
        icon: "fa-gamepad",
        subcategories: ["Action Figures & Collectibles", "Dolls & Dollhouses", "Building Sets & Blocks", "Educational Toys", "Puzzles & Games", "Outdoor Play", "Remote Control Toys", "Arts & Crafts for Kids", "Stuffed Animals & Plush Toys"]
    }
];

const seed = async () => {
    try {
        await sequelize.authenticate();
        console.log('✅ Connected to Database');

        // Sync models to ensure tables exist
        await Category.sync({ alter: true });
        await SubCategory.sync({ alter: true });

        for (const cat of CATEGORY_DATA) {
            const [category] = await Category.findOrCreate({
                where: { name: cat.name },
                defaults: {
                    slug: cat.name.toLowerCase().replace(/\s+/g, '-').replace(/&/g, 'and'),
                }
            });

            if (cat.subcategories && cat.subcategories.length > 0) {
                for (const subName of cat.subcategories) {
                    // Create unique slug by appending category name to avoid collisions (e.g. home-appliances)
                    const rawSlug = `${subName}-${cat.name}`.toLowerCase().replace(/\s+/g, '-').replace(/&/g, 'and').replace(/[^a-z0-9-]/g, '');

                    await SubCategory.findOrCreate({
                        where: { name: subName, categoryId: category.id },
                        defaults: {
                            slug: rawSlug
                        }
                    });
                }
            }
            console.log(`✅ Seeded ${cat.name}`);
        }

        console.log('🎉 Seeding Complete');
        process.exit(0);
    } catch (error) {
        console.error('❌ Seeding Failed:', error);
        process.exit(1);
    }
};

seed();
