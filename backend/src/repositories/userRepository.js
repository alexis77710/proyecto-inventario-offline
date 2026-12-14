// backend/src/repositories/userRepository.js
// Este archivo contiene funciones para interactuar 
// con la base de datos de usuarios.
// Se centra en validar la seguridad, 
// integridad y consistencia de los datos de usuario.

const { pool } = require('../config/database');

const getAllUsers = async () => {
    const result = await pool.query(
        `SELECT id, name, email, role, is_active, created_at
         FROM users
         WHERE deleted_at IS NULL
         ORDER BY created_at DESC`
    );
    return result.rows;
};

const updateUserRole = async (id, role) => {
    const result = await pool.query(
        `UPDATE users
         SET role = $1
         WHERE id = $2 AND deleted_at IS NULL
         RETURNING id, name, email, role, is_active, created_at`,
        [role, id]
    );
    return result.rows[0] || null;
};

const updateUserStatus = async (id, isActive) => {
    const result = await pool.query(
        `UPDATE users
         SET is_active = $1
         WHERE id = $2 AND deleted_at IS NULL
         RETURNING id, name, email, role, is_active, created_at`,
        [isActive, id]
    );
    return result.rows[0] || null;
};

module.exports = {
    getAllUsers,
    updateUserRole,
    updateUserStatus
};