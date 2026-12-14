// backend/src/index.js
// Archivo principal de arranque del backend

require('dotenv').config();
require('./config/database'); // Ejecuta el test de conexión
const { verifyToken, isAdmin } = require('./middlewares/authMiddleware');
const userRoutes = require('./routes/userRoutes');
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const inventoryRoutes = require('./routes/inventoryRoutes');
const syncRoutes = require('./routes/syncRoutes'); // <-- Nueva ruta de sincronización
const categoryRoutes = require('./routes/categoryRoutes');
const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Rutas públicas
app.use('/api/auth', authRoutes);

// Rutas protegidas con JWT
app.use('/api/products', verifyToken, productRoutes);
app.use('/api/inventory', verifyToken, inventoryRoutes);
app.use('/api/sync', verifyToken, syncRoutes); // <-- Conectamos el PULL (y luego el PUSH)
app.use('/api/categories', verifyToken, categoryRoutes);
app.use('/api/users', verifyToken, isAdmin, userRoutes);
// Ruta de prueba (Health Check)
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: '¡Backend del Sistema de Inventarios en línea!'
  });
});

// Solo abre el puerto 3000 si ejecutas este archivo directamente (npm run dev / node src/index.js)
// Cuando Jest lo importa con require(), esto da false y Supertest prueba la app en memoria
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 Servidor corriendo en http://localhost:${PORT}`);
  });
}

// Exportamos la app para que Supertest la pueda usar
module.exports = app;