// backend/tests/sync.test.js
// Este archivo contiene pruebas unitarias para la sincronización de datos entre el cliente offline y el servidor.
// Se centra en validar la seguridad, integridad y consistencia de los datos durante los procesos de PULL y PUSH.

const request = require('supertest');
const app = require('../src/index');
const { pool } = require('../src/config/database');

describe('Suite de Pruebas: Sincronización Offline-First (PULL y PUSH)', () => {
    let token;
    let testProductId;
    let testUserEmail;
    let lastSyncTime;
    const timestamp = Date.now();

    beforeAll(async () => {
        testUserEmail = `sync_admin_${timestamp}@test.com`;
        const password = 'SyncSeguro2026!';

        // 1. Registramos el usuario de prueba (cumpliendo todas las reglas Regex)
        await request(app).post('/api/auth/register').send({
            name: 'Admin Sync',
            email: testUserEmail,
            password
        });

        // 2. Lo ascendemos a ADMIN en PostgreSQL para probar el Soft Delete real
        await pool.query("UPDATE users SET role = 'ADMIN' WHERE email = $1", [testUserEmail]);

        // 3. Hacemos login para obtener el JWT
        const resLogin = await request(app).post('/api/auth/login').send({
            email: testUserEmail,
            password
        });
        token = resLogin.body.token;

        // 4. Creamos un producto exclusivo para esta suite (inicia con stock 0)
        const resProduct = await request(app)
            .post('/api/products')
            .set('Authorization', `Bearer ${token}`)
            .send({
                name: 'Producto Sync Test',
                sku: `SYNC-SKU-${timestamp}`,
                price: 50
            });

        testProductId = resProduct.body.id;
    });

    it('1. PULL (Full Sync): debe traer productos activos y la hora oficial del servidor', async () => {
        const res = await request(app)
            .get('/api/sync/pull')
            .set('Authorization', `Bearer ${token}`);

        expect(res.statusCode).toBe(200);
        expect(res.body.is_full_sync).toBe(true);
        expect(res.body).toHaveProperty('server_time');

        const found = res.body.changes.products.updated.find(p => p.id === testProductId);
        expect(found).toBeDefined();
        expect(found.stock_quantity).toBe(0);

        // Guardamos la marca de tiempo oficial para las pruebas de Delta Sync
        lastSyncTime = res.body.server_time;
    });

    it('2. PULL (Delta Sync): no debe traer nuestro producto si no ha cambiado', async () => {
        const res = await request(app)
            .get(`/api/sync/pull?last_sync=${encodeURIComponent(lastSyncTime)}`)
            .set('Authorization', `Bearer ${token}`);

        expect(res.statusCode).toBe(200);
        expect(res.body.is_full_sync).toBe(false);

        const foundUpdated = res.body.changes.products.updated.find(p => p.id === testProductId);
        expect(foundUpdated).toBeUndefined();
        expect(res.body.changes.products.deleted).not.toContain(testProductId);
    });

    it('3. Validaciones: debe rechazar last_sync inválido y lotes PUSH vacíos', async () => {
        const badPull = await request(app)
            .get('/api/sync/pull?last_sync=fecha-basura')
            .set('Authorization', `Bearer ${token}`);
        expect(badPull.statusCode).toBe(400);

        const badPush = await request(app)
            .post('/api/sync/push')
            .set('Authorization', `Bearer ${token}`)
            .send({ movements: [] });
        expect(badPush.statusCode).toBe(400);
    });

    it('4. PUSH por lotes: debe procesar FIFO, detectar duplicados y rechazar conflictos con éxito parcial', async () => {
        const keyIn = `sync-in-${timestamp}`;
        const keyOut = `sync-out-${timestamp}`;
        const keyReject = `sync-rej-${timestamp}`;

        const res = await request(app)
            .post('/api/sync/push')
            .set('Authorization', `Bearer ${token}`)
            .send({
                movements: [
                    {
                        product_id: testProductId,
                        type: 'IN',
                        quantity: 10,
                        reason: 'Ingreso offline',
                        idempotency_key: keyIn
                    },
                    {
                        product_id: testProductId,
                        type: 'OUT',
                        quantity: 4,
                        reason: 'Salida offline',
                        idempotency_key: keyOut
                    },
                    {
                        product_id: testProductId,
                        type: 'IN',
                        quantity: 10,
                        reason: 'Reintento duplicado',
                        idempotency_key: keyIn
                    },
                    {
                        product_id: testProductId,
                        type: 'OUT',
                        quantity: 50,
                        reason: 'Conflicto de stock',
                        idempotency_key: keyReject
                    }
                ]
            });

        expect(res.statusCode).toBe(200);
        expect(res.body.summary).toEqual({
            total: 4,
            applied: 2,
            duplicated: 1,
            rejected: 1,
            failed: 0
        });

        expect(res.body.results[0]).toMatchObject({ status: 'APPLIED', new_stock: 10, retryable: false });
        expect(res.body.results[1]).toMatchObject({ status: 'APPLIED', new_stock: 6, retryable: false });
        expect(res.body.results[2]).toMatchObject({ status: 'DUPLICATE', retryable: false });
        expect(res.body.results[3]).toMatchObject({ status: 'REJECTED', retryable: false });
    });

    it('5. PULL después del PUSH: debe detectar el stock actualizado en 6 vía Delta Sync', async () => {
        const res = await request(app)
            .get(`/api/sync/pull?last_sync=${encodeURIComponent(lastSyncTime)}`)
            .set('Authorization', `Bearer ${token}`);

        expect(res.statusCode).toBe(200);

        const updatedProduct = res.body.changes.products.updated.find(p => p.id === testProductId);
        expect(updatedProduct).toBeDefined();
        expect(updatedProduct.stock_quantity).toBe(6);

        lastSyncTime = res.body.server_time;
    });

    it('6. PULL con Soft Delete: debe reportar el ID en deleted cuando un ADMIN elimina el producto', async () => {
        const delRes = await request(app)
            .delete(`/api/products/${testProductId}`)
            .set('Authorization', `Bearer ${token}`);
        expect([200, 204]).toContain(delRes.statusCode);

        const pullRes = await request(app)
            .get(`/api/sync/pull?last_sync=${encodeURIComponent(lastSyncTime)}`)
            .set('Authorization', `Bearer ${token}`);

        expect(pullRes.statusCode).toBe(200);
        expect(pullRes.body.changes.products.deleted).toContain(testProductId);

        const stillInUpdated = pullRes.body.changes.products.updated.find(p => p.id === testProductId);
        expect(stillInUpdated).toBeUndefined();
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
