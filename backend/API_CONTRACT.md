# Contrato de API — Sistema de Inventarios Offline-First (v1.0)

**URL Base (desarrollo local):** `http://localhost:3000/api`  
*(En emulador Android usar `http://10.0.2.2:3000/api`; en dispositivo físico usar la IP local de la PC).*

## Convenciones Generales

* **Formato:** Todas las peticiones y respuestas usan `Content-Type: application/json`.
* **Autenticación:** Todas las rutas (excepto `/health` y `/auth/*`) requieren el header:
  ```http
  Authorization: Bearer <TOKEN_JWT>
  ```
* **Autorización en tiempo real:** Cada petición protegida verifica contra PostgreSQL el rol actual (`ADMIN` o `BODEGUERO`) y que el usuario siga activo (`is_active = true` y `deleted_at IS NULL`). Si una cuenta se desactiva, pierde acceso de inmediato (`401`).
* **Identificadores y fechas:** Todos los IDs son `UUID v4` y las fechas viajan en formato UTC `ISO 8601`.

### Códigos HTTP estándar
| Código | Significado |
| :--- | :--- |
| `200` / `201` | Operación exitosa / Recurso creado. |
| `400` | Error de validación de datos o regla de negocio (ej. stock insuficiente). |
| `401` | Token inválido/expirado, credenciales incorrectas o cuenta desactivada. |
| `403` | Token ausente o permisos insuficientes (ruta exclusiva `ADMIN`). |
| `404` | Recurso no encontrado o eliminado. |
| `409` | Conflicto (nombre/SKU duplicado o reutilización de `idempotency_key` con datos distintos). |
| `500` | Error interno inesperado del servidor. |

---

## 1. Salud del Servidor

### `GET /health` *(Pública)*
Verifica que el backend esté en línea.
```json
{
  "status": "ok",
  "message": "¡Backend del Sistema de Inventarios en línea!"
}
```

---

## 2. Autenticación (`/auth`)

### `POST /auth/register` *(Pública)*
Registra un nuevo usuario. El backend siempre fuerza el rol `BODEGUERO` por seguridad.
* **Validaciones:**
  * `name`: mínimo 3 caracteres, solo letras (con tildes/ñ) y espacios.
  * `email`: formato válido (se normaliza a minúsculas).
  * `password`: mínimo 12 caracteres, al menos 1 mayúscula, 1 número y 1 carácter especial.

**Body:**
```json
{
  "name": "Erick Mejia",
  "email": "erick@bodega.com",
  "password": "BodegaSegura2026!"
}
```
**Respuesta (`201`):** Devuelve el usuario creado (sin `password_hash`).

### `POST /auth/login` *(Pública)*
**Body:**
```json
{
  "email": "erick@bodega.com",
  "password": "BodegaSegura2026!"
}
```
**Respuesta (`200`):**
```json
{
  "message": "Login exitoso",
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "name": "Erick Mejia",
    "role": "BODEGUERO"
  }
}
```
*(El token expira en 24 horas).*

---

## 3. Categorías (`/categories`)

| Método | Ruta | Permiso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/categories` | Autenticado | Lista categorías activas ordenadas por nombre. |
| `POST` | `/categories` | `ADMIN` | Crea una categoría (`name` obligatorio, `description` opcional). |
| `PUT` | `/categories/:id` | `ADMIN` | Actualiza `name` y `description`. |
| `DELETE` | `/categories/:id` | `ADMIN` | Soft Delete (`deleted_at`). Se propaga en el PULL. |

---

## 4. Productos (`/products`)

| Método | Ruta | Permiso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/products` | Autenticado | Lista productos activos. |
| `POST` | `/products` | Autenticado | Crea producto (`name`, `sku` único, `price`, `category_id` opcional). |
| `PUT` | `/products/:id` | Autenticado | Edita datos del producto (el stock solo se modifica mediante movimientos). |
| `DELETE` | `/products/:id` | `ADMIN` | Soft Delete (`deleted_at`). Se propaga en el PULL. |

---

## 5. Inventario y Kardex (`/inventory`)

### `POST /inventory/movement` *(Autenticado)*
Registra un movimiento individual en línea (`IN` o `OUT`) dentro de una transacción ACID. El `user_id` se extrae automáticamente del JWT.

**Body:**
```json
{
  "product_id": "uuid-del-producto",
  "type": "OUT",
  "quantity": 3,
  "reason": "Venta en mostrador",
  "idempotency_key": "uuid-generado-en-flutter",
  "device_id": "android-pixel-bodega-01",
  "client_created_at": "2026-12-14T02:15:00.000Z"
}
```
* **Respuestas:** `201` creado, `200` con `already_processed: true` si es reintento idéntico, `409` si se reutilizó la misma `idempotency_key` con datos diferentes, `400` si no hay stock suficiente o el producto fue eliminado.

### `GET /inventory/movements` *(Autenticado — Consulta online)*
Devuelve el historial/Kardex paginado con datos de producto y usuario. **Nota:** El historial se consulta solo en línea; no se descarga en `/sync/pull`.

**Query params opcionales:**
* `product_id` (UUID)
* `type` (`IN` o `OUT`)
* `page` (entero, por defecto `1`)
* `limit` (entero entre `1` y `100`, por defecto `20`)

**Ejemplo:** `GET /api/inventory/movements?type=OUT&page=1&limit=20`

---

## 6. Motor Offline-First (`/sync`)

### `GET /sync/pull` *(Autenticado)*
Descarga el catálogo (categorías y productos).
* **Sin `last_sync` (Full Sync):** Devuelve todos los registros activos (`is_full_sync: true`).
* **Con `?last_sync=<ISO_8601>` (Delta Sync):** Devuelve únicamente lo creado/editado en `updated` y los IDs eliminados en `deleted` desde esa fecha (`is_full_sync: false`). Rechaza fechas futuras con `400`.

**Respuesta (`200`):**
```json
{
  "server_time": "2026-12-14T02:35:47.583Z",
  "is_full_sync": false,
  "changes": {
    "categories": {
      "updated": [],
      "deleted": []
    },
    "products": {
      "updated": [],
      "deleted": ["uuid-producto-eliminado"]
    }
  }
}
```

### `POST /sync/push` *(Autenticado)*
Recibe la cola de movimientos hechos sin internet y los ejecuta en orden secuencial (**FIFO**) con éxito parcial (un movimiento rechazado no cancela los válidos). Máximo **100 movimientos por lote**.

**Body:**
```json
{
  "device_id": "android-bodega-01",
  "movements": [
    {
      "product_id": "uuid-del-producto",
      "type": "IN",
      "quantity": 5,
      "reason": "Ingreso offline",
      "idempotency_key": "uuid-v4-generado-al-crear-el-movimiento",
      "client_created_at": "2026-12-14T01:10:00.000Z"
    }
  ]
}
```

**Respuesta (`200`):**
```json
{
  "server_time": "2026-12-14T01:26:25.094Z",
  "summary": {
    "total": 4,
    "applied": 2,
    "duplicated": 1,
    "rejected": 1,
    "failed": 0
  },
  "results": [
    { "idempotency_key": "k1", "status": "APPLIED", "retryable": false, "new_stock": 15 },
    { "idempotency_key": "k2", "status": "DUPLICATE", "retryable": false, "message": "Movimiento ya procesado anteriormente" },
    { "idempotency_key": "k3", "status": "REJECTED", "retryable": false, "error": "Stock insuficiente para realizar esta salida" },
    { "idempotency_key": "k4", "status": "FAILED", "retryable": true, "error": "Error temporal del servidor al procesar el movimiento" }
  ]
}
```

---

## 7. Gestión de Usuarios (`/users` — Solo `ADMIN`)

| Método | Ruta | Body | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/users` | — | Lista todos los usuarios activos (sin `password_hash`). |
| `PATCH` | `/users/:id/role` | `{ "role": "ADMIN" \| "BODEGUERO" }` | Cambia el rol de otro usuario (bloquea auto-modificación). |
| `PATCH` | `/users/:id/status` | `{ "is_active": true \| false }` | Activa o desactiva otra cuenta (bloquea auto-desactivación). |

---

## Reglas Obligatorias de Integración para Flutter

1. **Orden de sincronización al recuperar señal:** Ejecutar siempre **primero `POST /sync/push`** (vaciar cola local) y **luego `GET /sync/pull`** (bajar el estado oficial del servidor).
2. **Guardado atómico en `PULL`:** Guardar los cambios de `categories`/`products` y el nuevo `server_time` en una **misma transacción local** (Hive/Isar/SQLite). Nunca guardar el `server_time` antes de persistir los datos.
3. **Full Sync seguro:** Cuando `is_full_sync: true`, reemplazar el catálogo local con lo que llegó del servidor **sin borrar la cola de movimientos pendientes** que aún no se hayan sincronizado.
4. **Manejo estricto de resultados en `PUSH`:**
   * `APPLIED` y `DUPLICATE`: eliminar el movimiento de la cola pendiente.
   * `REJECTED` (`retryable: false`): sacarlo de la cola automática, conservar el mensaje de `error` y mostrar el conflicto al usuario.
   * `FAILED` (`retryable: true`): dejarlo en la cola para reintentar luego **conservando exactamente la misma `idempotency_key`** (nunca generar un UUID nuevo por reintento).
5. **Generación de `idempotency_key`:** Crear un `UUID v4` único en el momento exacto en que el usuario guarda el movimiento offline y no reutilizarlo jamás para otra operación distinta.