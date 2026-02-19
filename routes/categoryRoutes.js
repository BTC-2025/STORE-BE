const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');

router.post('/seed', categoryController.seedCategories); // Run this once to populate DB
router.get('/', categoryController.getAllCategories);

module.exports = router;
