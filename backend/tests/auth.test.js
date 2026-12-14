// backend/tests/auth.test.js
// Este archivo contiene pruebas unitarias para la autenticación de usuarios.
// Se centra en validar la seguridad y la integridad de los datos de registro y login.

// backend/tests/auth.test.js
// Este archivo contiene pruebas unitarias para la autenticación de usuarios.
// Se centra en validar la seguridad y la integridad de los datos de registro y login.

const request = require('supertest');
const app = require('../src/index');
const { pool } = require('../src/config/database');

describe('Suite de Pruebas: Autenticación y Seguridad', () => {
    const testUser = {
        name: 'Alexis Prueba',
        email: `prueba${Date.now()}@bodega.com`,
        password: 'Password123!',
        role: 'ADMIN' // Intentamos inyectar el rol ADMIN maliciosamente
    };

    it('1. Debe rechazar una contraseña débil', async () => {
        const res = await request(app).post('/api/auth/register').send({
            name: 'Juan Perez',
            email: 'juan@test.com',
            password: '123'
        });
        expect(res.statusCode).toBe(400);
        expect(res.body.error).toMatch(/contraseña/);
    });

    it('2. Debe registrar un usuario exitosamente (forzando rol BODEGUERO)', async () => {
        const res = await request(app).post('/api/auth/register').send(testUser);
        expect(res.statusCode).toBe(201);
        expect(res.body.user.role).toBe('BODEGUERO');
    });

    it('3. Debe iniciar sesión y recibir un Token JWT', async () => {
        const res = await request(app).post('/api/auth/login').send({
            email: testUser.email,
            password: testUser.password
        });
        expect(res.statusCode).toBe(200);
        expect(res.body).toHaveProperty('token');
    });

    afterAll(async () => {
        await pool.query('DELETE FROM users WHERE email = $1', [testUser.email]);
        await pool.end();
    });
});