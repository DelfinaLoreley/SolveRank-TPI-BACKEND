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
7. `20261018_result_times_centiseconds.sql`
8. `20261018_result_times_milliseconds.sql`
9. `20261019_torneos_favoritos.sql`

## Autenticación y roles

Las rutas protegidas aceptan la cookie `solverank_token`. El middleware también admite `Authorization: Bearer <JWT>` para clientes que no puedan usar cookies. El servidor valida el token y vuelve a consultar el rol vigente del usuario en MySQL.

Los roles usados por las rutas son `Competidor`, `Juez`, `Delegado`, `Organizador` y `Administrador`. Que una ruta permita un rol no siempre concede acceso a todos los registros: por ejemplo, un organizador o delegado sólo puede administrar resultados o consultar mezclas cuando está vinculado al torneo correspondiente.

En las tablas siguientes, **Público** significa que no requiere sesión. Los campos JSON se envían en el cuerpo de la solicitud con `Content-Type: application/json`, salvo que se indique otra cosa. Las respuestas se muestran de forma resumida; pueden contener campos adicionales según la consulta.

## API

Prefijo general: `/api`. Autenticación: `/api/auth`.

### Estado del servicio

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /salud` | Público | Ninguna | Texto indicando que Express está activo. |
| `GET /saluddb` | Público | Ninguna | `{ "mensaje": "Conexión a MySQL correcta" }`; devuelve `500` si no conecta. |

### Autenticación — `/api/auth`

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `POST /api/auth/registro` | Público | `nombre`, `apellido`, `email`, `password`, `idPais`, `idgenero`; opcionales `wcaid`, `fechaNacimiento` (`AAAA-MM-DD`). | `201`: `{ mensaje, usuario }`; crea una cuenta Competidor y establece la cookie. |
| `POST /api/auth/login` | Público | `email`, `password`. | `{ mensaje, usuario }`; establece la cookie de sesión. |
| `POST /api/auth/logout` | Sesión requerida | Ninguna. | `{ mensaje }`; elimina la cookie. |
| `GET /api/auth/miusuario` | Sesión requerida | Ninguna. | Datos del usuario autenticado. |
| `POST /api/auth/setPassword` | Sesión requerida | `password`. | `{ mensaje }`; define una contraseña para la cuenta. |
| `PATCH /api/auth/completar-registro-google` | Sesión requerida | `idPais`, `idgenero`, `fechaNacimiento`. | `{ mensaje }`; completa los datos requeridos del perfil Google. |
| `GET /api/auth/google` | Público | Ninguna. | Redirige al proveedor Google OAuth. |
| `GET /api/auth/google/callback` | Redirección OAuth | Parámetros OAuth que envía Google. | Procesa el acceso y redirige al frontend configurado. |

### Usuarios y perfiles — `/api/usuarios`

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /api/usuarios/buscar?texto=...` | Público | Query `texto` (entre 2 y 100 caracteres). | `{ competidores: [...] }`; búsqueda de perfiles/competidores. |
| `GET /api/usuarios/mi-perfil` | Sesión requerida | Ninguna. | Perfil y actividad del usuario autenticado. |
| `PUT /api/usuarios/mi-perfil` | Sesión requerida | `nombre`, `apellido`, `idPais`, `idGenero`, `fechaNacimiento`, `wcaid`. | `{ mensaje }`; actualiza el perfil propio. |
| `GET /api/usuarios/perfil/:idUsuario` | Público* | Path `idUsuario`. | Perfil público del usuario indicado. |
| `GET /api/usuarios/` | Público | Ninguna. | Respuesta placeholder `Lista de usuarios`; no es un listado real de usuarios. |

\* El perfil público limita los datos expuestos y, según el controlador, el acceso está pensado para perfiles de Competidor/Juez; consultá la implementación vigente si cambia esa política.

### Catálogos — `/api/paises` y `/api/generos`

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /api/paises/` | Público | Ninguna. | `{ paises: [{ idPais, pais }] }`. |
| `GET /api/generos/` | Público | Ninguna. | `{ generos: [{ id, genero }] }`. |

### Administración — `/api/admin`

Todas las rutas de este grupo requieren sesión y rol `Administrador`.

| Método y ruta | Entrada | Respuesta |
|---|---|---|
| `GET /api/admin/usuarios?buscar=...` | Query opcional `buscar` (máximo 100 caracteres). | `{ usuarios: [...] }`, hasta 30 coincidencias. |
| `GET /api/admin/roles` | Ninguna. | `{ roles: [...] }`. |
| `PUT /api/admin/usuarios/:idUsuario/rol` | Path `idUsuario`; JSON `{ "idTipoUsuario": 2 }`. | `{ mensaje, rol }`; no se permite cambiar el propio rol. |
| `POST /api/admin/usuarios` | JSON: `nombre`, `apellido`, `email`, `password`, `idPais`, `idGenero`, `idTipoUsuario`; opcionales `wcaid`, `fechaNacimiento`. | `201`: `{ mensaje, idUsuario }`. |

### Torneos — `/api/torneos`

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /api/torneos/` | Público | No recibe parámetros. | `{ torneos: [...], estadisticas: {...} }`; lista torneos y estadísticas generales para la página principal. |
| `GET /api/torneos/buscar?texto=...` | Público | Query `texto`; 2–100 caracteres. | `{ torneos: [...] }`, hasta 8 coincidencias; texto fuera del rango devuelve lista vacía. |
| `GET /api/torneos/detalle/:idTorneo` | Público | Path `idTorneo`. | Detalle del torneo, categorías, cronograma y datos relacionados. |
| `GET /api/torneos/categorias` | Público | Ninguna. | `{ categorias: [...] }` con las categorías disponibles. |
| `GET /api/torneos/catalogos` | Organizador | Ninguna. | `{ paises, provincias, ciudades, categorias, formatos, jueces, delegados }` para formularios de torneo. |
| `POST /api/torneos/` | Organizador | JSON del torneo: `nombre`, `idPais`, `idProvicncia` (el nombre de campo usado actualmente por el backend), `idCiudad`, `fecha_Inicio`, `fecha_fin`, `Fecha_Inicio_Inscripcion`, `Fecha_fin_Inscripcion`, `Contacto_Organizador`, `limite_participantes`, `direccion`, `categorias` (IDs), `formatos` (objeto indexado por ID de categoría), `rondas` (objeto indexado por ID de categoría), `cronograma` (arreglo), `jueces` y `delegados` (arreglos de IDs). `descripcion` y `Lugar_Venue` son opcionales. La imagen se envía opcionalmente en `imagenBase64` como Data URL (`data:image/png;base64,...` o `data:image/jpeg;base64,...`), con un máximo de 3 MB; no se usa `multipart/form-data`. | `201` `{ mensaje, idTorneo }`; crea el torneo y sus relaciones. |
| `GET /api/torneos/mis-torneos` | Organizador | Ninguna. | Torneos del organizador autenticado. |
| `GET /api/torneos/:idTorneo/mis-rondas` | Organizador dueño | Path `idTorneo`. | `{ rondas: [...] }` con rondas y estado de mezclas. |
| `GET /api/torneos/:idTorneo/inscripcion/estado` | Competidor o Juez | Path `idTorneo`. | `{ inscripto, categorias }`. |
| `POST /api/torneos/:idTorneo/inscripcion` | Competidor o Juez | Path `idTorneo`; JSON `{ "categorias": [1, 2] }` con IDs de categorías. | Confirmación y datos de inscripción; valida período, cupo y categorías. |
| `DELETE /api/torneos/:idTorneo/inscripcion` | Competidor o Juez | Path `idTorneo`. | Confirmación de cancelación; puede rechazarse si ya no corresponde cancelar. |
| `GET /api/torneos/mi-actividad` | Competidor, Juez, Delegado u Organizador | Ninguna. | Torneos vinculados al usuario según su rol y favoritos. |
| `GET /api/torneos/favoritos` | Cualquier usuario autenticado | Ninguna. | Lista de torneos favoritos del usuario. |
| `POST /api/torneos/favoritos/:idTorneo` | Cualquier usuario autenticado | Path `idTorneo`. | Agrega el torneo a favoritos y devuelve confirmación. |
| `DELETE /api/torneos/favoritos/:idTorneo` | Cualquier usuario autenticado | Path `idTorneo`. | Quita el torneo de favoritos y devuelve confirmación. |
| `GET /api/torneos/records?idPais=...&idGenero=...&idCategoria=...` | Público | Los tres filtros son opcionales; deben ser IDs positivos. | `{ records, estadisticas }`; consulta mejores marcas registradas, filtrables por país, género y categoría. |
| `GET /api/torneos/rankings?idCategoria=...&idPais=...&idGenero=...&tipo=media|single&pagina=...&idUsuario=...` | Público | `idCategoria` obligatorio; `idPais`, `idGenero`, `tipo`, `pagina` e `idUsuario` opcionales. `tipo` es `media` (predeterminado) o `single`; cada página contiene 11 resultados. | Ranking paginado con filtros, puesto del usuario consultado y estadísticas. |
| `GET /api/torneos/ranking/:idCategoria?limite=10` | Público | Path `idCategoria`; query `limite` opcional de 1 a 100 (por defecto 10). | `{ resultados: [...] }` ordenados por mejor tiempo individual. |
| `GET /api/torneos/:idTorneo/resultados/acceso` | Competidor, Juez, Delegado u Organizador* | Path `idTorneo`. | `{ torneo, rondas }` si la persona puede consultar la carga de resultados. |
| `GET /api/torneos/:idTorneo/resultados/rondas/:idRonda` | Competidor, Juez, Delegado u Organizador* | Path `idTorneo`, `idRonda`. | Datos de competidores e intentos de la ronda. |
| `POST /api/torneos/:idTorneo/resultados/rondas/:idRonda` | Delegado u Organizador* | Path `idTorneo`, `idRonda`; JSON `{ "idUsuario": 15, "intentos": ["12.34", "DNF", "10.20+2"] }`. | `{ mensaje }`; reemplaza los intentos de esa persona y ronda. |
| `GET /api/torneos/:idTorneo/resultados/publicos/completo` | Competidor o Juez | Path `idTorneo`. | `{ rondas: [...] }` con resultados completos publicados. |

\* El Organizador debe ser dueño del torneo; el Delegado debe estar asignado a ese torneo. La carga de resultados acepta tiempos `MM:SS.CC`, `+2`, `DNF` o `DNS`, y la cantidad de intentos debe coincidir con el formato de la ronda.

### Mezclas — `/api/mezclas`

Las mezclas son generadas por el módulo Tnoodle integrado y se marcan como no oficiales (`oficialWCA: false`). Consultarlas requiere ser el organizador dueño o un delegado designado; generarlas sólo puede el organizador dueño, una vez finalizada la inscripción.

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /api/mezclas/torneos/:idTorneo/acceso` | Organizador o Delegado con vínculo al torneo | Path `idTorneo`. | `{ puedeVerMezclas: true|false }`. |
| `GET /api/mezclas/torneos/:idTorneo/listado` | Organizador dueño o Delegado asignado | Path `idTorneo`. | `{ oficialWCA: false, mezclas: [...] }`; cada mezcla puede incluir SVG renderizado. |
| `POST /api/mezclas/torneos/:idTorneo/rondas/:idRonda/generar` | Organizador dueño | Path `idTorneo`, `idRonda`; JSON opcional `{ "grupo": "A" }` (por defecto `A`; letras, números, guion o guion bajo; máximo 50 caracteres). | Lote de mezclas generado y persistido. No permite regenerar el mismo grupo. |
| `GET /api/mezclas/torneos/:idTorneo/rondas/:idRonda` | Organizador dueño o Delegado asignado | Path `idTorneo`, `idRonda`; query opcional `grupo`. | Mezclas de la ronda/grupo con datos y SVG cuando está disponible. |
| `GET /api/mezclas/torneos/:idTorneo/rondas/:idRonda/:numeroMezcla/svg` | Organizador dueño o Delegado asignado | Path de torneo, ronda y número de mezcla; query opcional `grupo` (por defecto `A`). | JSON `{ oficialWCA: false, evento, numeroMezcla, svg }`; `svg` contiene el marcado SVG como texto. |

### Cómo usar las APIs según la tarea

- **Cuenta y sesión:** `registro`, `login`, `logout` y `miusuario` crean y mantienen la sesión. La cookie se adjunta en las siguientes peticiones del navegador.
- **Datos para formularios:** `paises`, `generos`, `categorias` y `catalogos` entregan opciones que el frontend necesita para registro, perfil o creación de torneos.
- **Exploración pública:** el listado, búsqueda y detalle de torneos alimentan el inicio y las fichas; `records`, `rankings` y `ranking/:idCategoria` alimentan las pantallas de resultados y clasificaciones.
- **Participación:** las rutas `inscripcion` y `favoritos` registran acciones de la persona autenticada; `mi-actividad` reúne torneos vinculados al usuario.
- **Gestión de eventos:** `mis-torneos`, `mis-rondas` y `resultados/rondas` son para operación del torneo. La autorización depende del rol y, en los casos correspondientes, de que el organizador sea dueño o el delegado esté asignado.
- **Mezclas:** el organizador genera y el organizador/delegado consulta secuencias por ronda y grupo. Las rutas las guardan y renderizan; el generador del proyecto no es oficial de WCA.
- **Administración:** `/api/admin` permite a una persona administradora buscar usuarios, consultar roles, crear cuentas y cambiar el rol de otra cuenta.

### Ejemplos de uso

En el cliente web, indicá `credentials: 'include'` para que el navegador mande y reciba la cookie de sesión. Este ejemplo registra una cuenta y luego consulta la lista pública de torneos:

```js
const API = 'http://localhost:3000/api';

const registro = await fetch(`${API}/auth/registro`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  credentials: 'include',
  body: JSON.stringify({
    nombre: 'Ana',
    apellido: 'Pérez',
    email: 'ana@example.com',
    password: 'ClaveSegura123',
    idPais: 1,
    idgenero: 1
  })
});

if (!registro.ok) {
  throw new Error((await registro.json()).mensaje);
}

const respuesta = await fetch(`${API}/torneos`, {
  credentials: 'include'
});
const { torneos, estadisticas } = await respuesta.json();
console.log(torneos, estadisticas);
```

Una ruta de escritura autenticada sigue el mismo patrón: método HTTP, JSON en el cuerpo y credenciales incluidas. Por ejemplo, para inscribirse se envían las categorías seleccionadas:

```js
const respuesta = await fetch(`${API}/torneos/42/inscripcion`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  credentials: 'include',
  body: JSON.stringify({ categorias: [1, 3] })
});
const resultado = await respuesta.json();
```

Para depurar desde terminal, `curl` permite conservar la cookie en un archivo local:

Registro (el servidor devuelve la cookie de sesión):

```bash
curl -i -X POST http://localhost:3000/api/auth/registro \
  -H 'Content-Type: application/json' \
  -d '{"nombre":"Ana","apellido":"Pérez","email":"ana@example.com","password":"ClaveSegura123","idPais":1,"idgenero":1}'
```

Consulta autenticada por cookie (guardá la cookie recibida durante el login o registro):

```bash
curl -i -b cookies.txt -c cookies.txt http://localhost:3000/api/auth/miusuario
```

Para que `curl` cree ese archivo al iniciar sesión, usá `-c cookies.txt` también en la petición de login:

```bash
curl -i -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","password":"ClaveSegura123"}'
```

En producción, serví frontend y backend con una configuración compatible con `SameSite=Lax`; el navegador conserva la cookie automáticamente. El JWT no se expone en el JSON de login/registro. Para integraciones que no puedan usar cookies, enviá `Authorization: Bearer <JWT>` si disponés del token.

## Errores frecuentes

Las respuestas de error suelen ser JSON con la propiedad `mensaje`.

- `400`: entrada ausente, formato incorrecto o identificador inválido.
- `401`: falta una sesión válida o el token expiró.
- `403`: el rol no está habilitado o el usuario no tiene acceso a ese recurso/torneo.
- `404`: no existe el usuario, torneo, ronda o recurso solicitado.
- `409`: conflicto de datos, como correo duplicado o grupo de mezclas ya generado.
- `422`: datos sintácticamente válidos pero no soportados por la operación, por ejemplo una categoría no soportada por el generador.
- `500`: error interno o de configuración; revisar la consola del servidor.

## Notas de implementación

- El backend permite solicitudes CORS con credenciales; en despliegues públicos conviene limitar los orígenes al dominio del frontend.
- Las imágenes de torneos disponibles localmente se sirven desde `/uploads/torneos/...`.
- Aunque el repositorio contiene un directorio `api/modelos/live`, actualmente no hay rutas Live montadas en `/api`; este README documenta solamente endpoints activos.
- `npm test` no ejecuta pruebas: el script del paquete aún es el marcador `no test specified`.
