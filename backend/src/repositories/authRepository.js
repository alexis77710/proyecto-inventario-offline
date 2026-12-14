// authRepository.js
// en este archivo se encuentran las funciones para interactuar 
// con la base de datos 
// relacionadas con la autenticación de usuarios.

const { pool } = require('../config/database');

const createUser = async (userData) => {
    const { name, email, password_hash, role } = userData;
    const result = await pool.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, created_at',
        [name, email, password_hash, role || 'BODEGUERO']
    );
    return result.rows[0];
};

const getUserByEmail = async (email) => {
    const result = await pool.query(
        'SELECT * FROM users WHERE email = $1 AND deleted_at IS NULL AND is_active = TRUE',
        [email]
    );
    return result.rows[0];
};

module.exports = { createUser, getUserByEmail };