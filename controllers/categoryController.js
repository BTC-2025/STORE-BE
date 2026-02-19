const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');

// Provided by user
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

exports.seedCategories = async (req, res) => {
    try {
        for (const cat of CATEGORY_DATA) {
            // Find or create Category
            const [category, created] = await Category.findOrCreate({
                where: { name: cat.name },
                defaults: {
                    slug: cat.name.toLowerCase().replace(/\s+/g, '-').replace(/&/g, 'and'),
                    // icon: cat.icon 
                    // If Category model doesn't have icon, we skip or add it. 
                    // Assuming basic model for now based on file read.
                }
            });

            // Handle Subcategories
            if (cat.subcategories && cat.subcategories.length > 0) {
                for (const subName of cat.subcategories) {
                    await SubCategory.findOrCreate({
                        where: { name: subName, categoryId: category.id },
                        defaults: {
                            slug: subName.toLowerCase().replace(/\s+/g, '-').replace(/&/g, 'and')
                        }
                    });
                }
            }
        }
        res.json({ message: "Categories seeded successfully", data: CATEGORY_DATA });
    } catch (error) {
        console.error("Error seeding categories:", error);
        res.status(500).json({ error: "Failed to seed categories" });
    }
};

exports.getAllCategories = async (req, res) => {
    try {
        const categories = await Category.findAll({
            include: [{
                model: SubCategory,
                as: 'subcategories',
                attributes: ['id', 'name', 'slug']
            }],
            order: [['name', 'ASC']]
        });
        res.json(categories);
    } catch (error) {
        console.error("Error fetching categories:", error);
        res.status(500).json({ error: "Failed to fetch categories" });
    }
};
