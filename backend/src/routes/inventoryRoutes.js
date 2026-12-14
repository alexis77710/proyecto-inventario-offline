// routes/inventoryRoutes.js
// Este archivo define las rutas relacionadas con los movimientos de inventario

const express = require('express');
const router = express.Router();
const inventoryController = require('../controllers/inventoryController');

router.post('/movement', inventoryController.createMovement);
router.get('/movements', inventoryController.getMovements);

module.exports = router;