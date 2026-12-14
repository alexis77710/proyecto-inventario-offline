const { pool } = require('../config/database');

const getAllCategories = async () => {
    const result = await pool.query(
        `SELECT id, name, description, created_at, updated_at
         FROM categories
         WHERE deleted_at IS NULL
         ORDER BY name ASC`
    );
    return result.rows;
};

const createCategory = async ({ name, description = null }) => {
    const result = await pool.query(
        `INSERT INTO categories (name, description)
         VALUES ($1, $2)
         RETURNING id, name, description, created_at, updated_at`,
        [name, description]
    );
    return result.rows[0];
};

const updateCategory = async (id, { name, description }) => {
    const result = await pool.query(
        `UPDATE categories
         SET name = $1,
             description = COALESCE($2, description)
         WHERE id = $3 AND deleted_at IS NULL
         RETURNING id, name, description, created_at, updated_at`,
        [name, description !== undefined ? description : null, id]
    );
    return result.rows[0] || null;
};

const deleteCategory = async (id) => {
    const result = await pool.query(
        `UPDATE categories
         SET deleted_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING id, name, deleted_at`,
        [id]
    );
    return result.rows[0] || null;
};

module.exports = {
    getAllCategories,
    createCategory,
    updateCategory,
    deleteCategory
};