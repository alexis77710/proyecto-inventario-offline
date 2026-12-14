// authMiddleware.js
// Este archivo contiene el middleware para verificar la autenticación de usuarios
// mediante tokens JWT.
// Traemos también el rol actual desde la base de datos
const jwt = require("jsonwebtoken");
const { pool } = require("../config/database");

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  if (!authHeader)
    return res
      .status(403)
      .json({ error: "Se requiere un token para acceder a esta ruta" });

  const token = authHeader.split(" ")[1];
  if (!token)
    return res.status(403).json({ error: "Formato de token inválido" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // AQUÍ ADENTRO es donde debe ir la consulta completa con el role
    const result = await pool.query(
      "SELECT role, is_active, deleted_at FROM users WHERE id = $1",
      [decoded.id],
    );
    const userDb = result.rows[0];

    if (!userDb || !userDb.is_active || userDb.deleted_at !== null) {
      return res
        .status(401)
        .json({
          error: "Tu cuenta ha sido desactivada. Habla con el administrador.",
        });
    }

    req.user = { id: decoded.id, role: userDb.role };
    next();
  } catch (error) {
    return res.status(401).json({ error: "Token inválido o expirado" });
  }
};

const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === "ADMIN") {
    next();
  } else {
    return res
      .status(403)
      .json({
        error: "Acceso denegado. Se requieren permisos de Administrador.",
      });
  }
};

module.exports = { verifyToken, isAdmin };
