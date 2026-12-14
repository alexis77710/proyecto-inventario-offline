// backend/src/controllers/inventoryController.js
// Este archivo contiene los controladores para la gestión de inventario
//  y movimientos.
// Se centra en validar la seguridad, 
// integridad y consistencia de los datos de inventario.

const inventoryRepo = require('../repositories/inventoryRepository');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PAGE_LIMIT = 100;

const createMovement = async (req, res) => {
    try {
        const {
            product_id,
            type,
            quantity,
            reason,
            idempotency_key,
            device_id,
            client_created_at
        } = req.body;

        if (!product_id || !type || !quantity || !idempotency_key) {
            return res.status(400).json({
                error: 'product_id, type, quantity e idempotency_key son obligatorios'
            });
        }

        if (type !== 'IN' && type !== 'OUT') {
            return res.status(400).json({ error: 'El tipo de movimiento debe ser IN o OUT' });
        }

        if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({ error: 'La cantidad debe ser un número entero mayor a cero' });
        }

        if (client_created_at && isNaN(Date.parse(client_created_at))) {
            return res.status(400).json({
                error: 'client_created_at debe ser una fecha válida en formato ISO 8601'
            });
        }

        const result = await inventoryRepo.registerMovement({
            product_id,
            type,
            quantity,
            reason: reason ? String(reason).trim() : null,
            idempotency_key: String(idempotency_key).trim(),
            user_id: req.user.id,
            device_id: device_id ? String(device_id).trim() : null,
            client_created_at: client_created_at || null
        });

        if (result.already_processed) {
            return res.status(200).json(result);
        }

        res.status(201).json(result);
    } catch (error) {
        console.error(error);

        if (error.message === 'Conflicto de idempotencia: esta llave ya fue usada con datos diferentes') {
            return res.status(409).json({ error: error.message });
        }

        if (
            error.message === 'Stock insuficiente para realizar esta salida' ||
            error.message === 'Producto no encontrado o ha sido eliminado'
        ) {
            return res.status(400).json({ error: error.message });
        }

        res.status(500).json({ error: 'Error al registrar el movimiento de inventario' });
    }
};

const getMovements = async (req, res) => {
    try {
        const { product_id, type, page = '1', limit = '20' } = req.query;

        if (product_id && !UUID_REGEX.test(product_id)) {
            return res.status(400).json({ error: 'El parámetro product_id no es un UUID válido' });
        }

        let normalizedType = null;
        if (type) {
            normalizedType = String(type).trim().toUpperCase();
            if (normalizedType !== 'IN' && normalizedType !== 'OUT') {
                return res.status(400).json({ error: 'El parámetro type debe ser IN o OUT' });
            }
        }

        const parsedPage = parseInt(page, 10);
        const parsedLimit = parseInt(limit, 10);

        if (isNaN(parsedPage) || parsedPage < 1) {
            return res.status(400).json({ error: 'El parámetro page debe ser un entero mayor o igual a 1' });
        }

        if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_PAGE_LIMIT) {
            return res.status(400).json({
                error: `El parámetro limit debe ser un entero entre 1 y ${MAX_PAGE_LIMIT}`
            });
        }

        const data = await inventoryRepo.getMovements({
            product_id: product_id || null,
            type: normalizedType,
            page: parsedPage,
            limit: parsedLimit
        });

        res.status(200).json(data);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Error al consultar el historial de movimientos' });
    }
};

module.exports = { createMovement, getMovements };