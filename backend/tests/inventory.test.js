// backend/tests/inventory.test.js
// Este archivo contiene pruebas unitarias para la gestión de inventario y movimientos.
// Se centra en validar la seguridad, integridad y consistencia de los datos de inventario.

const request = require('supertest');
const app = require('../src/index');
const { pool } = require('../src/config/database');

describe('Suite de Pruebas: Inventario y Movimientos', () => {
    let testProductId;
    let testUserEmail;
    let token;
    const idempotencyKey = `test-mov-${Date.now()}`;

    beforeAll(async () => {
        testUserEmail = `bodeguero_${Date.now()}@test.com`;
        const password = 'Password123!';

        // 1. Registramos un usuario de prueba
        await request(app).post('/api/auth/register').send({
            name: 'Test Bodeguero',
            email: testUserEmail,
            password
        });

        // 2. Hacemos Login para que nos dé el JWT
        const resLogin = await request(app).post('/api/auth/login').send({
            email: testUserEmail,
            password
        });

        token = resLogin.body.token;
    });

    it('1. Debe crear un producto para probar', async () => {
        const res = await request(app)
            .post('/api/products')
            .set('Authorization', `Bearer ${token}`)
            .send({
                name: 'Producto de Prueba',
                sku: `TEST-SKU-${Date.now()}`,
                price: 100
            });

        expect(res.statusCode).toBe(201);
        expect(res.body).toHaveProperty('id');
        testProductId = res.body.id;
    });

    it('2. Debe hacer un ingreso (IN) de 10 unidades', async () => {
        const res = await request(app)
            .post('/api/inventory/movement')
            .set('Authorization', `Bearer ${token}`)
            .send({
                product_id: testProductId,
                type: 'IN',
                quantity: 10,
                reason: 'Carga de prueba',
                idempotency_key: idempotencyKey
            });

        expect(res.statusCode).toBe(201);
        expect(res.body.newStock).toBe(10);
    });

    it('3. Debe bloquear un movimiento duplicado (Idempotencia)', async () => {
        const res = await request(app)
            .post('/api/inventory/movement')
            .set('Authorization', `Bearer ${token}`)
            .send({
                product_id: testProductId,
                type: 'IN',
                quantity: 10,
                reason: 'Carga de prueba',
                idempotency_key: idempotencyKey
            });

        expect(res.statusCode).toBe(200);
        expect(res.body.already_processed).toBe(true);
    });

    it('4. Debe bloquear una salida mayor al stock (Stock Insuficiente)', async () => {
        const res = await request(app)
            .post('/api/inventory/movement')
            .set('Authorization', `Bearer ${token}`)
            .send({
                product_id: testProductId,
                type: 'OUT',
                quantity: 50,
                reason: 'Intento de robo jajaja',
                idempotency_key: `test-mov-rob-${Date.now()}`
            });

        expect(res.statusCode).toBe(400);
        expect(res.body.error).toBe('Stock insuficiente para realizar esta salida');
    });

    afterAll(async () => {
        if (testProductId) {
            await pool.query('DELETE FROM inventory_movements WHERE product_id = $1', [testProductId]);
            await pool.query('DELETE FROM products WHERE id = $1', [testProductId]);
        }
        if (testUserEmail) {
            await pool.query('DELETE FROM users WHERE email = $1', [testUserEmail]);
        }
        await pool.end();
    });
});