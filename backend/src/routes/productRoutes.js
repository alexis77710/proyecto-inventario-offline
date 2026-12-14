// routes/productRoutes.js
// Este archivo define las rutas relacionadas con los productos

const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { isAdmin } = require('../middlewares/authMiddleware'); // <-- Importamos el cadenero VIP
router.get('/', productController.getProducts);
router.post('/', productController.createProduct);
// Agrega esto debajo de tus rutas GET y POST actuales
router.put('/:id', productController.updateProduct);
// en la ruta PUT, ':id' es un parámetro de ruta 
// que representa el UUID del producto que queremos actualizar

// Le ponemos el candado isAdmin SOLO a la ruta de eliminar
router.delete('/:id', isAdmin, productController.deleteProduct);
// que representa el UUID del producto que queremos eliminar (soft delete)


module.exports = router;