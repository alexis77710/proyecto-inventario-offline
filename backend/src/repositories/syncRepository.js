// syncRepository.js
// Este archivo contiene las funciones de acceso a datos
//  para la sincronización de datos entre el cliente offline y 
// el servidor.

const { pool } = require('../config/database');
const inventoryRepo = require('./inventoryRepository');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const KNOWN_BUSINESS_ERRORS = [
    'Stock insuficiente para realizar esta salida',
    'Producto no encontrado',
    'Producto no encontrado o ha sido eliminado',
    'Conflicto de idempotencia: esta llave ya fue usada con datos diferentes'
];

const splitUpdatedAndDeleted = (rows) => {
    const updated = [];
    const deleted = [];

    for (const row of rows) {
        if (row.deleted_at !== null) {
            deleted.push(row.id);
        } else {
            const { deleted_at, ...cleanRow } = row;
            updated.push(cleanRow);
        }
    }

    return { updated, deleted };
};

const getPullChanges = async (lastSync) => {
    const timeResult = await pool.query('SELECT CURRENT_TIMESTAMP AS server_time');
    const serverTime = timeResult.rows[0].server_time;

    // Caso A: Primera sincronización (Full Sync)
    if (!lastSync) {
        const [activeProducts, activeCategories] = await Promise.all([
            pool.query(
                `SELECT id, category_id, name, sku, stock_quantity, price, created_at, updated_at
                 FROM products
                 WHERE deleted_at IS NULL
                 ORDER BY updated_at ASC`
            ),
            pool.query(
                `SELECT id, name, description, created_at, updated_at
                 FROM categories
                 WHERE deleted_at IS NULL
                 ORDER BY updated_at ASC`
            )
        ]);

        return {
            server_time: serverTime,
            is_full_sync: true,
            changes: {
                categories: {
                    updated: activeCategories.rows,
                    deleted: []
                },
                products: {
                    updated: activeProducts.rows,
                    deleted: []
                }
            }
        };
    }

    // Caso B: Sincronización incremental (Delta Sync)
    const [changedProducts, changedCategories] = await Promise.all([
        pool.query(
            `SELECT id, category_id, name, sku, stock_quantity, price, created_at, updated_at, deleted_at
             FROM products
             WHERE updated_at >= $1 OR deleted_at >= $1
             ORDER BY updated_at ASC`,
            [lastSync]
        ),
        pool.query(
            `SELECT id, name, description, created_at, updated_at, deleted_at
             FROM categories
             WHERE updated_at >= $1 OR deleted_at >= $1
             ORDER BY updated_at ASC`,
            [lastSync]
        )
    ]);

    return {
        server_time: serverTime,
        is_full_sync: false,
        changes: {
            categories: splitUpdatedAndDeleted(changedCategories.rows),
            products: splitUpdatedAndDeleted(changedProducts.rows)
        }
    };
};

const processPushMovements = async (movements, userId, batchDeviceId = null) => {
    const results = [];
    const summary = {
        total: movements.length,
        applied: 0,
        duplicated: 0,
        rejected: 0,
        failed: 0
    };

    for (const item of movements) {
        const {
            product_id,
            type,
            quantity,
            reason,
            idempotency_key,
            device_id,
            client_created_at
        } = item || {};

        if (!idempotency_key || typeof idempotency_key !== 'string' || !idempotency_key.trim()) {
            summary.rejected++;
            results.push({
                idempotency_key: idempotency_key || null,
                status: 'REJECTED',
                retryable: false,
                error: 'La llave de idempotencia (idempotency_key) es obligatoria'
            });
            continue;
        }

        const cleanKey = idempotency_key.trim();

        if (!product_id || !UUID_REGEX.test(product_id)) {
            summary.rejected++;
            results.push({
                idempotency_key: cleanKey,
                status: 'REJECTED',
                retryable: false,
                error: 'El product_id no es un UUID válido'
            });
            continue;
        }

        if (type !== 'IN' && type !== 'OUT') {
            summary.rejected++;
            results.push({
                idempotency_key: cleanKey,
                status: 'REJECTED',
                retryable: false,
                error: 'El tipo de movimiento debe ser IN o OUT'
            });
            continue;
        }

        if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
            summary.rejected++;
            results.push({
                idempotency_key: cleanKey,
                status: 'REJECTED',
                retryable: false,
                error: 'La cantidad debe ser un número entero mayor a cero'
            });
            continue;
        }

        if (client_created_at && isNaN(Date.parse(client_created_at))) {
            summary.rejected++;
            results.push({
                idempotency_key: cleanKey,
                status: 'REJECTED',
                retryable: false,
                error: 'client_created_at debe ser una fecha válida en formato ISO 8601'
            });
            continue;
        }

        const effectiveDeviceId = device_id || batchDeviceId;

        try {
            const movementResult = await inventoryRepo.registerMovement({
                product_id,
                type,
                quantity,
                reason: reason ? String(reason).trim() : 'Sincronización offline',
                idempotency_key: cleanKey,
                user_id: userId,
                device_id: effectiveDeviceId ? String(effectiveDeviceId).trim() : null,
                client_created_at: client_created_at || null
            });

            if (movementResult.already_processed) {
                summary.duplicated++;
                results.push({
                    idempotency_key: cleanKey,
                    status: 'DUPLICATE',
                    retryable: false,
                    message: 'Movimiento ya procesado anteriormente'
                });
            } else {
                summary.applied++;
                results.push({
                    idempotency_key: cleanKey,
                    status: 'APPLIED',
                    retryable: false,
                    new_stock: movementResult.newStock
                });
            }
        } catch (error) {
            if (KNOWN_BUSINESS_ERRORS.includes(error.message)) {
                summary.rejected++;
                results.push({
                    idempotency_key: cleanKey,
                    status: 'REJECTED',
                    retryable: false,
                    error: error.message
                });
            } else {
                console.error(`Error inesperado en PUSH [${cleanKey}]:`, error);
                summary.failed++;
                results.push({
                    idempotency_key: cleanKey,
                    status: 'FAILED',
                    retryable: true,
                    error: 'Error temporal del servidor al procesar el movimiento'
                });
            }
        }
    }

    const timeResult = await pool.query('SELECT CURRENT_TIMESTAMP AS server_time');

    return {
        server_time: timeResult.rows[0].server_time,
        summary,
        results
    };
};

module.exports = { getPullChanges, processPushMovements };