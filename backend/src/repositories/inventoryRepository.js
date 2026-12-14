// repositories/inventoryRepository.js

// Aquí usaremos una Transacción SQL (BEGIN, COMMIT, ROLLBACK). 
// Esto garantiza que si falla el registro del movimiento o 
// falla la actualización del stock, 
// se cancele todo y el inventario no se dañe.

const { pool } = require('../config/database');

const registerMovement = async (movementData) => {
    const {
        product_id,
        type,
        quantity,
        reason,
        idempotency_key,
        user_id = null,
        device_id = null,
        client_created_at = null
    } = movementData;

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Verificar idempotencia estricta
        const checkDuplicate = await client.query(
            'SELECT * FROM inventory_movements WHERE idempotency_key = $1',
            [idempotency_key]
        );

        if (checkDuplicate.rows.length > 0) {
            const existing = checkDuplicate.rows[0];

            const isSamePayload =
                existing.product_id === product_id &&
                existing.type === type &&
                Number(existing.quantity) === Number(quantity);

            if (!isSamePayload) {
                throw new Error('Conflicto de idempotencia: esta llave ya fue usada con datos diferentes');
            }

            await client.query('ROLLBACK');
            return {
                error: 'Movimiento ya registrado previamente',
                already_processed: true,
                data: existing
            };
        }

        // 2. Registrar el movimiento con trazabilidad completa
        const movementResult = await client.query(
            `INSERT INTO inventory_movements
            (product_id, type, quantity, reason, idempotency_key, user_id, device_id, client_created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *`,
            [product_id, type, quantity, reason, idempotency_key, user_id, device_id, client_created_at]
        );
        const newMovement = movementResult.rows[0];

        // 3. Actualizar el stock del producto (solo si no está eliminado)
        const stockOperator = type === 'IN' ? '+' : '-';

        const productResult = await client.query(
            `UPDATE products
             SET stock_quantity = stock_quantity ${stockOperator} $1
             WHERE id = $2 AND deleted_at IS NULL
             RETURNING *`,
            [quantity, product_id]
        );

        if (productResult.rows.length === 0) {
            throw new Error('Producto no encontrado o ha sido eliminado');
        }

        const updatedProduct = productResult.rows[0];

        // 4. Validar que el stock no quede negativo
        if (updatedProduct.stock_quantity < 0) {
            throw new Error('Stock insuficiente para realizar esta salida');
        }

        await client.query('COMMIT');
        return { movement: newMovement, newStock: updatedProduct.stock_quantity };

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
};

const getMovements = async ({ product_id, type, page = 1, limit = 20 }) => {
    const conditions = [];
    const params = [];

    if (product_id) {
        params.push(product_id);
        conditions.push(`m.product_id = $${params.length}`);
    }

    if (type) {
        params.push(type);
        conditions.push(`m.type = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    // 1. Contamos el total de registros que cumplen el filtro para la paginación
    const countResult = await pool.query(
        `SELECT COUNT(*)::int AS total FROM inventory_movements m ${whereClause}`,
        params
    );
    const total = countResult.rows[0].total;

    // 2. Traemos la página solicitada enriquecida con producto y usuario
    const dataParams = [...params, limit, offset];
    const limitParamIndex = params.length + 1;
    const offsetParamIndex = params.length + 2;

    const movementsResult = await pool.query(
        `SELECT
            m.id,
            m.product_id,
            p.name AS product_name,
            p.sku AS product_sku,
            m.type,
            m.quantity,
            m.reason,
            m.idempotency_key,
            m.user_id,
            u.name AS user_name,
            u.email AS user_email,
            m.device_id,
            m.client_created_at,
            m.created_at
         FROM inventory_movements m
         LEFT JOIN products p ON m.product_id = p.id
         LEFT JOIN users u ON m.user_id = u.id
         ${whereClause}
         ORDER BY m.created_at DESC
         LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}`,
        dataParams
    );

    return {
        pagination: {
            total,
            page,
            limit,
            total_pages: Math.ceil(total / limit)
        },
        movements: movementsResult.rows
    };
};

module.exports = { registerMovement, getMovements };