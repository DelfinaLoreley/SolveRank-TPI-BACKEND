const db = require('../../config/db/conexion');

const CATEGORIAS_EXCLUIDAS_SQL = "LOWER(TRIM(c.categoria)) NOT IN ('3x3x3 fmc', '3x3x3 multi-blind', '3x3 fm', '3x3 mbld')";
const CACHE_MS = 15000;
const cacheMarcas = new Map();
const cargasPendientes = new Map();

function calcularMedia(formato, intentos) {
    const nombre = String(formato || '').toUpperCase();
    if (nombre === 'AO5' && intentos.length === 5) {
        const centrales = intentos.map((valor) => valor ?? Infinity).sort((a, b) => a - b).slice(1, -1);
        return centrales.every(Number.isFinite)
            ? centrales.reduce((suma, valor) => suma + valor, 0) / centrales.length
            : null;
    }
    if (nombre === 'MO3' && intentos.length === 3 && intentos.every(Number.isFinite)) {
        return intentos.reduce((suma, valor) => suma + valor, 0) / intentos.length;
    }
    return null;
}

async function cargarMarcas(categorias) {
    const claveCache = categorias.join(',');
    const cache = cacheMarcas.get(claveCache);
    if (cache && Date.now() - cache.actualizado < CACHE_MS) return cache.marcas;
    if (cargasPendientes.has(claveCache)) return cargasPendientes.get(claveCache);

    const cargaPendiente = (async () => {
        const marcadores = categorias.map(() => '?').join(',');
        const [filas] = await db.execute(
            `SELECT rct.idCategoria, i.idTorneo, i.idRonda, i.idUsuario,
                    f.formato, f.cantidad_Solves AS cantidadIntentos,
                    CASE
                        WHEN UPPER(COALESCE(i.penalizacion, '')) IN ('DNF', 'DNS') OR i.tiempo IS NULL THEN NULL
                        ELSE ROUND((HOUR(i.tiempo) * 3600
                            + MINUTE(i.tiempo) * 60
                            + SECOND(i.tiempo)
                            + MICROSECOND(i.tiempo) / 1000000
                            + CASE WHEN UPPER(COALESCE(i.penalizacion, '')) IN ('+2', '2') THEN 2 ELSE 0 END) * 100)
                    END AS tiempoCentesimas
             FROM intentos_x_competidor i
             INNER JOIN rondas_x_categoria_x_torneo rct
                ON rct.idTorneo = i.idTorneo AND rct.idRonda = i.idRonda
             INNER JOIN categorias c ON c.idCategoria = rct.idCategoria
             INNER JOIN formato_x_categoria_x_torneo fct
                ON fct.idTorneo = rct.idTorneo AND fct.idCategoria = rct.idCategoria
             INNER JOIN formatos f ON f.idFormato = fct.idFormato
             WHERE ${CATEGORIAS_EXCLUIDAS_SQL} AND rct.idCategoria IN (${marcadores})
             ORDER BY rct.idCategoria, i.idUsuario, i.idTorneo, i.idRonda, i.id`,
            categorias
        );

        const rondas = new Map();
        const personales = new Map();
        const mundiales = new Map();
        for (const fila of filas) {
            const idCategoria = Number(fila.idCategoria);
            const idUsuario = Number(fila.idUsuario);
            const llavePersona = `${idCategoria}:${idUsuario}`;
            const llaveRonda = `${llavePersona}:${fila.idTorneo}:${fila.idRonda}`;
            if (!personales.has(llavePersona)) personales.set(llavePersona, { single: Infinity, media: Infinity });
            if (!rondas.has(llaveRonda)) {
                rondas.set(llaveRonda, {
                    idCategoria,
                    idUsuario,
                    formato: String(fila.formato || '').toUpperCase(),
                    cantidad: Number(fila.cantidadIntentos),
                    intentos: []
                });
            }
            const tiempo = fila.tiempoCentesimas === null ? null : Number(fila.tiempoCentesimas);
            rondas.get(llaveRonda).intentos.push(tiempo);
            if (Number.isFinite(tiempo)) {
                const persona = personales.get(llavePersona);
                persona.single = Math.min(persona.single, tiempo);
            }
        }

        for (const ronda of rondas.values()) {
            if (ronda.intentos.length !== ronda.cantidad) continue;
            const media = calcularMedia(ronda.formato, ronda.intentos);
            if (media === null) continue;
            const persona = personales.get(`${ronda.idCategoria}:${ronda.idUsuario}`);
            persona.media = Math.min(persona.media, media);
        }

        for (const [llave, persona] of personales) {
            const idCategoria = Number(llave.split(':')[0]);
            if (!mundiales.has(idCategoria)) mundiales.set(idCategoria, { single: Infinity, media: Infinity });
            const mundial = mundiales.get(idCategoria);
            mundial.single = Math.min(mundial.single, persona.single);
            mundial.media = Math.min(mundial.media, persona.media);
        }

        const serializar = (valor) => Number.isFinite(valor) ? valor / 100 : null;
        const respuesta = new Map();
        for (const [llave, persona] of personales) {
            const idCategoria = Number(llave.split(':')[0]);
            const mundial = mundiales.get(idCategoria) || {};
            respuesta.set(llave, {
                prSingle: serializar(persona.single),
                prMedia: serializar(persona.media),
                wrSingle: serializar(mundial.single),
                wrMedia: serializar(mundial.media)
            });
        }
        cacheMarcas.set(claveCache, { marcas: respuesta, actualizado: Date.now() });
        return respuesta;
    })();

    cargasPendientes.set(claveCache, cargaPendiente);
    try {
        return await cargaPendiente;
    } finally {
        cargasPendientes.delete(claveCache);
    }
}

async function obtenerMarcasTiempos(pares) {
    if (!pares.length) return [];
    const categorias = [...new Set(pares.map(({ idCategoria }) => Number(idCategoria)))].sort((a, b) => a - b);
    const cache = await cargarMarcas(categorias);
    return pares.map(({ idCategoria, idUsuario }) => ({
        idCategoria,
        idUsuario,
        ...(cache.get(`${idCategoria}:${idUsuario}`) || {
            prSingle: null, prMedia: null, wrSingle: null, wrMedia: null
        })
    }));
}

function invalidarCacheMarcas() {
    cacheMarcas.clear();
}

module.exports = { obtenerMarcasTiempos, invalidarCacheMarcas };
