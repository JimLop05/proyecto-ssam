// backend_ssam/src/controllers/ireController.js
// ============================================================
// MÓDULO: ÍNDICE DE RIESGO EDUCATIVO (IRE)
// ============================================================
// Calcula el riesgo educativo por distrito y por unidad educativa
// usando 4 dimensiones ponderadas (Rendimiento, Participación,
// Cobertura, Brecha) según el marco de calidad educativa UNESCO.
//
// Pesos calibrados según disponibilidad y calidad de datos:
//   - Rendimiento:     40% (datos completos en todos los distritos)
//   - Participación:   20% (datos disponibles vía PERTENECE + INTENTO)
//   - Cobertura:       25% (avance 70% + desfase 30%)
//   - Brecha:          15% (requiere al menos 2 distritos con datos)
// ============================================================

const pool = require('../config/db');

// ---------- Constantes institucionales ----------
const ID_GRADO_FIJO = 6;          // 6to de secundaria
const ID_ASIGNATURA_FIJA = 2;      // Matemáticas
const NOTA_MINIMA_APROBACION = 51; // Umbral boliviano
const TOTAL_UNIDADES_GRADO6 = 8;   // Unidades temáticas de 6to

// ---------- Pesos del IRE ----------
const PESOS = {
    rendimiento: 0.40,
    participacion: 0.20,
    cobertura: 0.25,
    brecha: 0.15,
};

// ---------- Sub-pesos de cobertura ----------
const PESOS_COBERTURA = {
    avance: 0.70,   // 70% del componente
    desfase: 0.30,  // 30% del componente
};

// ---------- Umbrales de clasificación ----------
const UMBRALES = {
    estable: { min: 0, max: 20, color: '#10b981', label: 'Estable' },
    observacion: { min: 21, max: 45, color: '#f59e0b', label: 'En observación' },
    riesgo: { min: 46, max: 70, color: '#f97316', label: 'En riesgo' },
    critico: { min: 71, max: 100, color: '#ef4444', label: 'Crítico' },
};

// ============================================================
// HELPERS
// ============================================================

function clasificarNivel(ire) {
    if (ire === null || ire === undefined) return 'Sin datos';
    if (ire <= UMBRALES.estable.max) return UMBRALES.estable.label;
    if (ire <= UMBRALES.observacion.max) return UMBRALES.observacion.label;
    if (ire <= UMBRALES.riesgo.max) return UMBRALES.riesgo.label;
    return UMBRALES.critico.label;
}

function obtenerColorNivel(ire) {
    if (ire === null || ire === undefined) return '#94a3b8';
    if (ire <= UMBRALES.estable.max) return UMBRALES.estable.color;
    if (ire <= UMBRALES.observacion.max) return UMBRALES.observacion.color;
    if (ire <= UMBRALES.riesgo.max) return UMBRALES.riesgo.color;
    return UMBRALES.critico.color;
}

function calcRiesgoRendimiento(promedio) {
    if (promedio === null || promedio === undefined) return null;
    if (promedio >= NOTA_MINIMA_APROBACION) return 0;
    return ((NOTA_MINIMA_APROBACION - promedio) / NOTA_MINIMA_APROBACION) * 100;
}

function calcRiesgoParticipacion(inscritos, conIntentos) {
    if (!inscritos || inscritos === 0) return null;
    const pct = (conIntentos / inscritos) * 100;
    return 100 - pct;
}

function calcRiesgoCobertura(unidadesPlanificadas, totalItems, itemsInferiores) {
    // 3A. Avance
    const pctAvance = totalItems > 0
        ? (unidadesPlanificadas / totalItems) * 100
        : 0;
    const riesgoAvance = 100 - pctAvance;

    // 3B. Desfase (solo si hay items planificados)
    let riesgoDesfase = 0;
    if (totalItems > 0) {
        const pctDesfase = (itemsInferiores / totalItems) * 100;
        if (pctDesfase === 0) riesgoDesfase = 0;
        else if (pctDesfase < 15) riesgoDesfase = pctDesfase * 0.5;
        else if (pctDesfase < 40) riesgoDesfase = pctDesfase * 0.8;
        else riesgoDesfase = Math.min(100, pctDesfase * 1.2);
    }

    const cobertura = PESOS_COBERTURA.avance * riesgoAvance +
                      PESOS_COBERTURA.desfase * riesgoDesfase;

    return {
        riesgo: cobertura,
        desglose: {
            pct_avance: Math.round(pctAvance * 10) / 10,
            riesgo_avance: Math.round(riesgoAvance * 10) / 10,
            pct_desfase: totalItems > 0 ? Math.round((itemsInferiores / totalItems) * 1000) / 10 : 0,
            riesgo_desfase: Math.round(riesgoDesfase * 10) / 10,
        }
    };
}

function calcRiesgoBrecha(promedioDistrito, promedioDepto) {
    if (promedioDistrito === null || promedioDepto === null) return null;
    const brecha = promedioDepto - promedioDistrito;
    if (brecha <= 0) return 0;
    return Math.min(100, brecha * 2);
}

function calcularIRE(componentes) {
    const disponibles = [];
    if (componentes.rendimiento !== null) disponibles.push({ valor: componentes.rendimiento, peso: PESOS.rendimiento });
    if (componentes.participacion !== null) disponibles.push({ valor: componentes.participacion, peso: PESOS.participacion });
    if (componentes.cobertura !== null) disponibles.push({ valor: componentes.cobertura, peso: PESOS.cobertura });
    if (componentes.brecha !== null) disponibles.push({ valor: componentes.brecha, peso: PESOS.brecha });

    if (disponibles.length === 0) return { ire: null, nivel: 'Sin datos', color: '#94a3b8' };

    const pesoTotal = disponibles.reduce((s, c) => s + c.peso, 0);
    const ireBruto = disponibles.reduce((s, c) => s + c.valor * c.peso, 0);
    const ire = ireBruto / pesoTotal;

    const ireRedondeado = Math.round(ire * 10) / 10;
    return {
        ire: ireRedondeado,
        nivel: clasificarNivel(ireRedondeado),
        color: obtenerColorNivel(ireRedondeado),
    };
}

// ============================================================
// GET /api/subdirector/ire
// Query params:
//   - nivel=distrito | ue (default: distrito)
//   - id_distrito=<id> (solo cuando nivel=ue)
// ============================================================
const getIRE = async (req, res) => {
    const idUsuario = req.user.id;
    const { nivel = 'distrito', id_distrito } = req.query;

    try {
        // 0. Obtener el departamento del subdirector
        const deptoRes = await pool.query(
            `SELECT d.id_departamento, d.nombreD
             FROM subdir_dep sd
             JOIN departamento d ON d.id_usuariosd = sd.id_usuariosd
             WHERE sd.id_usuariosd = $1
             LIMIT 1`,
            [idUsuario]
        );

        if (deptoRes.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No tienes un departamento asignado'
            });
        }

        const { id_departamento, nombred } = deptoRes.rows[0];

        // ============================================================
        // 1. PROMEDIO GENERAL DEL DEPARTAMENTO (para brecha)
        // ============================================================
        const promedioDeptoRes = await pool.query(
            `SELECT AVG(i.nota_unidad_tematica)::numeric(5,2) AS promedio
             FROM distrito d
             JOIN ue ON ue.id_distrito = d.id_distrito
             JOIN clase c ON c.id_ue = ue.id_ue
             JOIN evaluacion ev ON ev.id_clase = c.id_clase
             JOIN intento i ON i.id_evaluacion = ev.id_evaluacion
             WHERE d.id_departamento = $1
               AND i.nota_unidad_tematica IS NOT NULL`,
            [id_departamento]
        );

        const promedioDepto = promedioDeptoRes.rows[0]?.promedio
            ? Number(promedioDeptoRes.rows[0].promedio)
            : null;

        // ============================================================
        // 2. QUERY PRINCIPAL (distrito o UE)
        // ============================================================
        let querySQL;
        let params;

        if (nivel === 'ue') {
            if (!id_distrito) {
                return res.status(400).json({
                    success: false,
                    message: 'Debes especificar id_distrito cuando nivel=ue'
                });
            }
            querySQL = _queryPorUE();
            params = [parseInt(id_distrito)];
        } else {
            querySQL = _queryPorDistrito();
            params = [id_departamento];
        }

        const dataRes = await pool.query(querySQL, params);
        const filas = dataRes.rows;

        // ============================================================
        // 3. CALCULAR IRE PARA CADA FILA
        // ============================================================
        const items = filas.map((fila) => {
            const promedio = fila.promedio !== null ? Number(fila.promedio) : null;
            const inscritos = Number(fila.total_inscritos) || 0;
            const conIntentos = Number(fila.estudiantes_con_intentos) || 0;
            const unidadesPlan = Number(fila.unidades_planificadas) || 0;
            const totalItemsPlan = Number(fila.total_items_planificados) || 0;
            const itemsInferiores = Number(fila.items_grado_inferior) || 0;

            // 1. Rendimiento
            const rRendimiento = calcRiesgoRendimiento(promedio);

            // 2. Participación
            const rParticipacion = calcRiesgoParticipacion(inscritos, conIntentos);

            // 3. Cobertura
            const cobObj = calcRiesgoCobertura(unidadesPlan, totalItemsPlan, itemsInferiores);
            const rCobertura = totalItemsPlan > 0 || unidadesPlan > 0 ? cobObj.riesgo : null;

            // 4. Brecha
            const rBrecha = calcRiesgoBrecha(promedio, promedioDepto);

            // IRE final
            const ire = calcularIRE({
                rendimiento: rRendimiento,
                participacion: rParticipacion,
                cobertura: rCobertura,
                brecha: rBrecha,
            });

            return {
                id: fila.id,
                nombre: fila.nombre,
                codigo: fila.codigo || null,
                ire: ire.ire,
                nivel: ire.nivel,
                color: ire.color,
                desglose: {
                    rendimiento: {
                        valor: rRendimiento !== null ? Math.round(rRendimiento * 10) / 10 : null,
                        peso: PESOS.rendimiento,
                    },
                    participacion: {
                        valor: rParticipacion !== null ? Math.round(rParticipacion * 10) / 10 : null,
                        peso: PESOS.participacion,
                    },
                    cobertura: {
                        valor: rCobertura !== null ? Math.round(rCobertura * 10) / 10 : null,
                        peso: PESOS.cobertura,
                        detalle: cobObj.desglose,
                    },
                    brecha: {
                        valor: rBrecha !== null ? Math.round(rBrecha * 10) / 10 : null,
                        peso: PESOS.brecha,
                    },
                },
                metricas: {
                    promedio,
                    total_inscritos: inscritos,
                    estudiantes_con_intentos: conIntentos,
                    pct_participacion: inscritos > 0
                        ? Math.round((conIntentos / inscritos) * 1000) / 10
                        : null,
                    unidades_planificadas: unidadesPlan,
                    total_items_planificados: totalItemsPlan,
                    items_grado_inferior: itemsInferiores,
                },
            };
        });

        // ============================================================
        // 4. ORDENAR: primero los que tienen IRE, luego "Sin datos"
        // ============================================================
        items.sort((a, b) => {
            if (a.ire === null && b.ire === null) return 0;
            if (a.ire === null) return 1;
            if (b.ire === null) return -1;
            return b.ire - a.ire; // Mayor IRE = mayor riesgo = primero
        });

        // ============================================================
        // 5. RESUMEN
        // ============================================================
        const conDatos = items.filter((i) => i.ire !== null);
        const distribucion = {
            estable: conDatos.filter((i) => i.ire <= UMBRALES.estable.max).length,
            observacion: conDatos.filter((i) => i.ire > UMBRALES.estable.max && i.ire <= UMBRALES.observacion.max).length,
            riesgo: conDatos.filter((i) => i.ire > UMBRALES.observacion.max && i.ire <= UMBRALES.riesgo.max).length,
            critico: conDatos.filter((i) => i.ire > UMBRALES.riesgo.max).length,
        };

        const irePromedio = conDatos.length > 0
            ? conDatos.reduce((s, i) => s + i.ire, 0) / conDatos.length
            : null;

        return res.json({
            success: true,
            data: {
                departamento: nombred,
                gestion: new Date().getFullYear(),
                nivel,
                resumen: {
                    total_entidades: items.length,
                    con_datos: conDatos.length,
                    sin_datos: items.length - conDatos.length,
                    ire_promedio: irePromedio !== null ? Math.round(irePromedio * 10) / 10 : null,
                    nivel_promedio: clasificarNivel(irePromedio),
                    promedio_departamento: promedioDepto,
                    distribucion,
                },
                items,
            }
        });

    } catch (error) {
        console.error('Error en getIRE:', error);
        return res.status(500).json({
            success: false,
            message: 'Error al calcular el Índice de Riesgo Educativo',
            error: error.message,
        });
    }
};
// ============================================================
// Query para nivel DISTRITO
// ============================================================
function _queryPorDistrito() {
    return `
        WITH
        rendimiento AS (
            SELECT
                d.id_distrito,
                AVG(i.nota_unidad_tematica)::numeric(5,2) AS promedio,
                COUNT(DISTINCT ev.id_usuarioE)::int AS estudiantes_con_intentos
            FROM distrito d
            LEFT JOIN ue ON ue.id_distrito = d.id_distrito
            LEFT JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN evaluacion ev ON ev.id_clase = c.id_clase
            LEFT JOIN intento i ON i.id_evaluacion = ev.id_evaluacion
            WHERE d.id_departamento = $1::int
              AND i.nota_unidad_tematica IS NOT NULL
            GROUP BY d.id_distrito
        ),
        participacion AS (
            SELECT
                d.id_distrito,
                COUNT(DISTINCT p.id_usuarioE)::int AS total_inscritos,
                COUNT(DISTINCT p.id_usuarioE) FILTER (WHERE i.id_intento IS NOT NULL)::int AS estudiantes_con_intentos
            FROM distrito d
            JOIN ue ON ue.id_distrito = d.id_distrito
            JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN pertenece p ON p.id_clase = c.id_clase
            LEFT JOIN evaluacion ev ON ev.id_clase = c.id_clase AND ev.id_usuarioE = p.id_usuarioE
            LEFT JOIN intento i ON i.id_evaluacion = ev.id_evaluacion
            WHERE d.id_departamento = $1::int
            GROUP BY d.id_distrito
        ),
        cobertura AS (
            SELECT
                d.id_distrito,
                COUNT(DISTINCT ut.id_unid_tem)::int AS unidades_planificadas,
                COUNT(DISTINCT ef.id_item)::int AS total_items_planificados,
                COUNT(DISTINCT ef.id_item) FILTER (WHERE ut.id_grado < ${ID_GRADO_FIJO})::int AS items_grado_inferior
            FROM distrito d
            LEFT JOIN ue ON ue.id_distrito = d.id_distrito
            LEFT JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN planificacion p ON p.id_clase = c.id_clase
            LEFT JOIN esta_formado ef ON ef.id_planificacion = p.id_planificacion
            LEFT JOIN item it ON it.id_item = ef.id_item
            LEFT JOIN unidadtematica ut ON ut.id_unid_tem = it.id_unid_tem
                AND ut.id_asig = ${ID_ASIGNATURA_FIJA}
            WHERE d.id_departamento = $1::int
            GROUP BY d.id_distrito
        )
        SELECT
            d.id_distrito AS id,
            d.nombreD AS nombre,
            d.codigo_distrito AS codigo,
            r.promedio,
            COALESCE(p.total_inscritos, 0)::int AS total_inscritos,
            COALESCE(p.estudiantes_con_intentos, 0)::int AS estudiantes_con_intentos,
            COALESCE(cob.unidades_planificadas, 0)::int AS unidades_planificadas,
            COALESCE(cob.total_items_planificados, 0)::int AS total_items_planificados,
            COALESCE(cob.items_grado_inferior, 0)::int AS items_grado_inferior
        FROM distrito d
        LEFT JOIN rendimiento r ON r.id_distrito = d.id_distrito
        LEFT JOIN participacion p ON p.id_distrito = d.id_distrito
        LEFT JOIN cobertura cob ON cob.id_distrito = d.id_distrito
        WHERE d.id_departamento = $1::int
        ORDER BY d.nombreD;
    `;
}

// ============================================================
// Query para nivel UE (dentro de un distrito)
// ============================================================
function _queryPorUE() {
    return `
        WITH
        rendimiento AS (
            SELECT
                ue.id_ue,
                AVG(i.nota_unidad_tematica)::numeric(5,2) AS promedio,
                COUNT(DISTINCT ev.id_usuarioE)::int AS estudiantes_con_intentos
            FROM ue
            LEFT JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN evaluacion ev ON ev.id_clase = c.id_clase
            LEFT JOIN intento i ON i.id_evaluacion = ev.id_evaluacion
            WHERE ue.id_distrito = $1::int
              AND i.nota_unidad_tematica IS NOT NULL
            GROUP BY ue.id_ue
        ),
        participacion AS (
            SELECT
                ue.id_ue,
                COUNT(DISTINCT p.id_usuarioE)::int AS total_inscritos,
                COUNT(DISTINCT p.id_usuarioE) FILTER (WHERE i.id_intento IS NOT NULL)::int AS estudiantes_con_intentos
            FROM ue
            LEFT JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN pertenece p ON p.id_clase = c.id_clase
            LEFT JOIN evaluacion ev ON ev.id_clase = c.id_clase AND ev.id_usuarioE = p.id_usuarioE
            LEFT JOIN intento i ON i.id_evaluacion = ev.id_evaluacion
            WHERE ue.id_distrito = $1::int
            GROUP BY ue.id_ue
        ),
        cobertura AS (
            SELECT
                ue.id_ue,
                COUNT(DISTINCT ut.id_unid_tem)::int AS unidades_planificadas,
                COUNT(DISTINCT ef.id_item)::int AS total_items_planificados,
                COUNT(DISTINCT ef.id_item) FILTER (WHERE ut.id_grado < ${ID_GRADO_FIJO})::int AS items_grado_inferior
            FROM ue
            LEFT JOIN clase c ON c.id_ue = ue.id_ue
            LEFT JOIN planificacion p ON p.id_clase = c.id_clase
            LEFT JOIN esta_formado ef ON ef.id_planificacion = p.id_planificacion
            LEFT JOIN item it ON it.id_item = ef.id_item
            LEFT JOIN unidadtematica ut ON ut.id_unid_tem = it.id_unid_tem
                AND ut.id_asig = ${ID_ASIGNATURA_FIJA}
            WHERE ue.id_distrito = $1::int
            GROUP BY ue.id_ue
        )
        SELECT
            ue.id_ue AS id,
            ue.nombre AS nombre,
            ue.codigo_ue AS codigo,
            r.promedio,
            COALESCE(p.total_inscritos, 0)::int AS total_inscritos,
            COALESCE(p.estudiantes_con_intentos, 0)::int AS estudiantes_con_intentos,
            COALESCE(cob.unidades_planificadas, 0)::int AS unidades_planificadas,
            COALESCE(cob.total_items_planificados, 0)::int AS total_items_planificados,
            COALESCE(cob.items_grado_inferior, 0)::int AS items_grado_inferior
        FROM ue
        LEFT JOIN rendimiento r ON r.id_ue = ue.id_ue
        LEFT JOIN participacion p ON p.id_ue = ue.id_ue
        LEFT JOIN cobertura cob ON cob.id_ue = ue.id_ue
        WHERE ue.id_distrito = $1::int
        ORDER BY ue.nombre;
    `;
}

module.exports = {
    getIRE,
};