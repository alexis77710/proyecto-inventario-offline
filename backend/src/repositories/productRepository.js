// Repositorio de productos
// Aquí es donde definimos las funciones que interactúan 
// con la base de datos para los productos

const { pool } = require('../config/database');

const getAllProducts = async () => {
    // Solo traemos los que no están eliminados (soft delete)
    const result = await pool.query('SELECT * FROM products WHERE deleted_at IS NULL');
    return result.rows;
};

const createProduct = async (productData) => {
    const { name, sku, price } = productData;
    const result = await pool.query(
        'INSERT INTO products (name, sku, price) VALUES ($1, $2, $3) RETURNING *',
        [name, sku, price]
    );
    return result.rows[0];
};

const updateProduct = async (id, productData) => {
    const { name, sku, price } = productData;
    // OJO: No actualizamos 'updated_at' porque nuestro Trigger de Postgres lo hace solo 😎
    const result = await pool.query(
        'UPDATE products SET name = $1, sku = $2, price = $3 WHERE id = $4 RETURNING *',
        [name, sku, price, id]
    );
    return result.rows[0];
};

const deleteProduct = async (id) => {
    // SOFT DELETE: Solo marcamos la fecha de eliminación
    const result = await pool.query(
        'UPDATE products SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1 RETURNING *',
        [id]
    );
    return result.rows[0];
};

module.exports = { getAllProducts, createProduct, updateProduct, deleteProduct };