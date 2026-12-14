// syncRoutes.js
// Este archivo contiene las rutas para la sincronización de datos entre el cliente offline y el servidor.

const express = require('express');
const router = express.Router();
const syncController = require('../controllers/syncController');


router.get('/pull', syncController.pullChanges);
router.post('/push', syncController.pushChanges);
module.exports = router;