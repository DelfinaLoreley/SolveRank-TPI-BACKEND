# SolveRank — Backend

API REST del sistema SolveRank, desarrollada con Node.js, Express y MySQL. Este documento describe cómo preparar y ejecutar el servidor y las rutas que están montadas en el código actual.

## Contenido

- [Tecnologías](#tecnologías)
- [Requisitos](#requisitos)
- [Instalación y ejecución](#instalación-y-ejecución)
- [Variables de entorno](#variables-de-entorno)
- [Base de datos](#base-de-datos)
- [Autenticación y roles](#autenticación-y-roles)
- [API](#api)
- [Errores frecuentes](#errores-frecuentes)
- [Notas de implementación](#notas-de-implementación)

## Tecnologías

- Node.js y Express 5 para el servidor HTTP y las rutas REST.
- MySQL, accedido mediante `mysql2/promise` y un pool de conexiones.
- JWT en cookie `HttpOnly` para mantener la sesión; `bcrypt` para proteger contraseñas.
- `cors` y `cookie-parser` para solicitudes desde el frontend y lectura de cookies.
- `google-auth-library` para el inicio de sesión con Google.
- Integración del generador Tnoodle para producir mezclas de competencias.
- Vercel Blob para el almacenamiento de archivos en despliegues que lo configuren.

## Requisitos

- Node.js compatible con las dependencias del proyecto y npm.
- Una instancia MySQL con el esquema base de SolveRank y un usuario con permisos sobre esa base.
- Credenciales de Google OAuth si se va a habilitar ese método de inicio de sesión.
- El módulo del generador Tnoodle compilado en `../port/dist/index.js` para generar o renderizar mezclas.

## Instalación y ejecución

Desde esta carpeta (`Backend/`):

```bash
npm install
```

Creá un archivo `.env` con los valores del apartado [Variables de entorno](#variables-de-entorno). Asegurate de que MySQL esté disponible y que el esquema base exista. Luego iniciá el servidor:

```bash
# Desarrollo (reinicia al detectar cambios)
npm run dev

# Ejecución normal
npm start
```

Por defecto, el servidor escucha en `http://localhost:3000`. Comprobá el proceso con `GET /salud` y la conexión a MySQL con `GET /saluddb`.

## Variables de entorno

Ejemplo de `.env` para desarrollo local:

```dotenv
PORT=3000
NODE_ENV=development

DB_HOST=localhost
DB_USER=tu_usuario_mysql
DB_PASSWORD=tu_contrasena_mysql
DB_NAME=solverank

JWT_SECRET=reemplazar_por_un_secreto_largo_y_aleatorio
JWT_EXPIRES_IN=1h

FRONTEND_URL=http://localhost:5173
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback

# Para almacenamiento en Vercel Blob, si el despliegue lo usa:
BLOB_READ_WRITE_TOKEN=
BLOB_STORE_ID=
VERCEL_OIDC_TOKEN=
```

`DB_HOST`, `DB_USER`, `DB_PASSWORD` y `DB_NAME` deben corresponder a la instancia MySQL. `JWT_SECRET` debe estar definido para emitir y validar sesiones; `JWT_EXPIRES_IN` es opcional y usa `1h` si se omite. En producción, configurá `NODE_ENV=production` para que la cookie de sesión use `Secure`. Las variables de Google y Blob sólo son necesarias para las funciones que las utilizan.

La cookie de sesión se llama `solverank_token`, es `HttpOnly`, tiene una duración de una hora y usa `SameSite=Lax`. El frontend debe enviar credenciales en las solicitudes autenticadas (por ejemplo, `credentials: 'include'` en `fetch` o `withCredentials: true` en Axios).

## Base de datos

El backend consulta tablas del esquema SolveRank, entre ellas usuarios, tipos de usuarios, torneos, categorías, inscripciones, rondas, formatos, resultados, países y géneros. Los archivos de `migrations/` son cambios incrementales sobre el esquema base; no constituyen por sí solos una creación completa de la base. Aplicalos en orden cronológico sobre una base preparada para esta versión.

Migraciones incluidas:

1. `20261015_administrador_role.sql`
2. `20261015_google_profile_completion.sql`
3. `20261016_mezclas_tnoodle.sql`
4. `20261017_tournament_registration_categories.sql`
5. `20261018_intentos_tiempo_centesimas.sql`
6. `20261018_remove_3x3_fm_mbld.sql`
