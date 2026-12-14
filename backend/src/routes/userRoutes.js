// backend/src/routes/userRoutes.js
// Este archivo define las rutas relacionadas con la gestión de usuarios.
// Se centra en validar la seguridad, 
// integridad y consistencia de los datos de usuario.

const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');

router.get('/', userController.getUsers);
router.patch('/:id/role', userController.updateUserRole);
router.patch('/:id/status', userController.updateUserStatus);

module.exports = router;