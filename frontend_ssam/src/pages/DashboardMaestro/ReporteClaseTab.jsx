// frontend_ssam/src/pages/DashboardMaestro/ReporteClaseTab.jsx
// ============================================================
// REPORTE DE CLASE · Matriz de rúbrica (mapa de calor)
// Filas = Unidades Temáticas · Columnas agrupadas por ÍTEM
// Detalle por unidad con barras VERTICALES (Recharts)
// Tooltip de matriz con position fixed + auto-flip arriba/abajo
// ============================================================

import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, AlertCircle, Info } from 'lucide-react';
import api from '../../api/axios';
import {
    RUBRICA,
    getRubrica,
    COLOR_SIN_EVALUAR,
} from '../../utils/rubrica';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    ReferenceLine,
} from 'recharts';

// ============================================================
// Tooltip custom para las barras de detalle
// ============================================================
function TooltipItem({ active, payload }) {
    if (!active || !payload || !payload.length) return null;
    const d = payload[0].payload;
    const rub = getRubrica(d.valor);
    return (
        <div className="grafico-tooltip">
            <p className="grafico-tooltip__titulo">{d.nombreCompleto}</p>
            {d.valor !== null ? (
                <p className="grafico-tooltip__valor" style={{ color: rub.color }}>
                    {d.valor}%
                    <span className="grafico-tooltip__nivel"> · {rub.nivel}</span>
                </p>
            ) : (
                <p className="grafico-tooltip__vacio">Sin evaluar</p>
            )}
            <p className="grafico-tooltip__detalle">
                {d.preguntas} pregunta{d.preguntas > 1 ? 's' : ''}
            </p>
        </div>
    );
}

// ============================================================
// Celda de la matriz con tooltip fixed (auto-flip arriba/abajo)
// ============================================================
function CeldaMatriz({ item, nombreUnidad, promedio }) {
    const [tooltip, setTooltip] = useState(null);
    // tooltip = { x, y, posicion: 'top' | 'bottom' }
    const ref = useRef(null);

    const rub = getRubrica(promedio);
    const bg = promedio !== null ? `${rub.color}cc` : `${COLOR_SIN_EVALUAR}33`;

    const handleEnter = () => {
        const el = ref.current;
        if (!el) return;

        const rect = el.getBoundingClientRect();
        const centroX = rect.left + rect.width / 2;
        const centroY = rect.top + rect.height / 2;

        // Estimamos altura del tooltip (~140px). Si el centro de la celda
        // está en el tercio superior, mostramos abajo; si no, arriba.
        const MITAD = window.innerHeight / 2;
        const posicion = centroY < MITAD ? 'bottom' : 'top';

        setTooltip({
            x: centroX,
            y: posicion === 'bottom' ? rect.bottom + 10 : rect.top - 10,
            posicion,
        });
    };

    const handleLeave = () => setTooltip(null);

    return (
        <>
            <td
                ref={ref}
                className="ec-matriz__celda ec-matriz__celda--item"
                colSpan={item.celdas.length}
                style={{ background: bg }}
                onMouseEnter={handleEnter}
                onMouseLeave={handleLeave}
            >
                <span className="ec-matriz__celda-valor">
                    {promedio !== null ? `${promedio}` : '—'}
                </span>
            </td>

            {tooltip && createPortal(
                <div
                    className={`ec-matriz__celda-tooltip-fixed ec-matriz__celda-tooltip-fixed--${tooltip.posicion}`}
                    style={{
                        left: tooltip.x,
                        top: tooltip.y,
                    }}
                >
                    <p className="ec-matriz__celda-tooltip__title">{item.nombreItem}</p>
                    <p
                        className="ec-matriz__celda-tooltip__valor"
                        style={{ color: rub.color }}
                    >
                        {promedio !== null ? `${promedio}%` : 'Sin evaluar'}
                        <span className="ec-matriz__celda-tooltip__nivel">
                            {' · '}{rub.nivel}
                        </span>
                    </p>
                    <p className="ec-matriz__celda-tooltip__detalle">
                        {item.celdas.length} pregunta{item.celdas.length > 1 ? 's' : ''}
                    </p>
                    <p className="ec-matriz__celda-tooltip__unidad">
                        Unidad: {nombreUnidad}
                    </p>
                </div>,
                document.body
            )}
        </>
    );
}

function ReporteClaseTab({ idClase }) {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [unidades, setUnidades] = useState([]);
    const [celdas, setCeldas] = useState([]);

    useEffect(() => {
        if (!idClase) return;
        cargarMatriz();
    }, [idClase]);

    const cargarMatriz = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(`/clases/${idClase}/estadisticas/matriz`);
            if (res.data.success) {
                const unidadesFiltradas = (res.data.data.unidades || []).filter(
                    (u) => !u.nombreUT.toLowerCase().includes('laboratorio')
                );
                const idsValidos = new Set(unidadesFiltradas.map((u) => u.id_unid_tem));
                const celdasFiltradas = (res.data.data.celdas || []).filter((c) =>
                    idsValidos.has(c.id_unid_tem)
                );
                setUnidades(unidadesFiltradas);
                setCeldas(celdasFiltradas);
            } else {
                setError(res.data.message || 'Error al cargar la matriz');
            }
        } catch (err) {
            console.error('Error al cargar matriz:', err);
            setError(err.response?.data?.message || 'Error al conectar con el servidor');
        } finally {
            setLoading(false);
        }
    };

    // ============================================================
    // AGRUPAR CELDAS POR UNIDAD → ÍTEM
    // ============================================================
    const itemsPorUnidad = useMemo(() => {
        const mapa = {};
        celdas.forEach((c) => {
            if (!mapa[c.id_unid_tem]) mapa[c.id_unid_tem] = {};
            if (!mapa[c.id_unid_tem][c.id_item]) {
                mapa[c.id_unid_tem][c.id_item] = {
                    id_item: c.id_item,
                    nombreItem: c.nombreItem || 'Sin ítem',
                    celdas: [],
                };
            }
            mapa[c.id_unid_tem][c.id_item].celdas.push(c);
        });

        Object.values(mapa).forEach((itemsMap) => {
            Object.values(itemsMap).forEach((item) => {
                item.celdas.sort((a, b) => a.numero - b.numero);
            });
        });

        const resultado = {};
        Object.entries(mapa).forEach(([idUnidad, itemsMap]) => {
            resultado[idUnidad] = Object.values(itemsMap);
        });
        return resultado;
    }, [celdas]);

    // ============================================================
    // HELPERS
    // ============================================================
    const calcularPromedioItem = (celdasItem) => {
        const conDatos = celdasItem.filter(
            (c) => c.promedio !== null && c.promedio !== undefined
        );
        if (conDatos.length === 0) return null;
        const suma = conDatos.reduce((acc, c) => acc + Number(c.promedio), 0);
        return Math.round(suma / conDatos.length);
    };

    // ============================================================
    // RENDER
    // ============================================================
    if (loading) {
        return (
            <div className="ec-tab-loading">
                <Loader2 className="dm-spin" size={24} />
                <p>Cargando matriz...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="ec-tab-error">
                <AlertCircle size={20} />
                <p>{error}</p>
            </div>
        );
    }

    if (unidades.length === 0) {
        return (
            <div className="ec-empty">
                <Info size={28} />
                <p className="ec-empty__title">Sin unidades temáticas configuradas</p>
                <p className="ec-empty__text">
                    Asegúrate de tener unidades creadas para este grado y asignatura.
                </p>
            </div>
        );
    }

    const maxPreguntas = Math.max(
        ...unidades.map((u) => {
            const items = itemsPorUnidad[u.id_unid_tem] || [];
            return items.reduce((acc, it) => acc + it.celdas.length, 0);
        }),
        1
    );

    return (
        <div className="ec-matriz-wrapper">
            {/* ===== LEYENDA ===== */}
            <div className="ec-leyenda">
                <span className="ec-leyenda__title">Rúbrica:</span>
                {RUBRICA.map((r) => (
                    <span
                        key={r.clase}
                        className="ec-leyenda__chip"
                        style={{
                            background: `${r.color}22`,
                            borderColor: r.color,
                            color: r.color,
                        }}
                    >
                        <span className="ec-leyenda__dot" style={{ background: r.color }} />
                        {r.nivel} ({r.min}–{r.max})
                    </span>
                ))}
                <span
                    className="ec-leyenda__chip"
                    style={{
                        background: `${COLOR_SIN_EVALUAR}22`,
                        borderColor: COLOR_SIN_EVALUAR,
                        color: COLOR_SIN_EVALUAR,
                    }}
                >
                    <span
                        className="ec-leyenda__dot"
                        style={{ background: COLOR_SIN_EVALUAR }}
                    />
                    Sin evaluar
                </span>
            </div>

            {/* ===== MATRIZ ===== */}
            <div className="ec-matriz-scroll">
                <table className="ec-matriz">
                    <thead>
                        <tr>
                            <th className="ec-matriz__head-unidad">Unidad Temática</th>
                            <th className="ec-matriz__head-items" colSpan={maxPreguntas}>
                                ÍTEMS
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {unidades.map((u) => {
                            const items = itemsPorUnidad[u.id_unid_tem] || [];
                            const totalPregsUnidad = items.reduce(
                                (acc, it) => acc + it.celdas.length,
                                0
                            );

                            if (items.length === 0) {
                                return (
                                    <tr key={u.id_unid_tem}>
                                        <td className="ec-matriz__unidad">
                                            <span className="ec-matriz__unidad-num">{u.orden}</span>
                                            <span className="ec-matriz__unidad-nombre">{u.nombreUT}</span>
                                        </td>
                                        <td className="ec-matriz__celda-vacia" colSpan={maxPreguntas}>
                                            Sin ítems registrados
                                        </td>
                                    </tr>
                                );
                            }

                            return (
                                <tr key={u.id_unid_tem}>
                                    <td className="ec-matriz__unidad">
                                        <span className="ec-matriz__unidad-num">{u.orden}</span>
                                        <span className="ec-matriz__unidad-nombre">{u.nombreUT}</span>
                                    </td>

                                    {items.map((item) => (
                                        <CeldaMatriz
                                            key={item.id_item}
                                            item={item}
                                            nombreUnidad={u.nombreUT}
                                            promedio={calcularPromedioItem(item.celdas)}
                                        />
                                    ))}

                                    {totalPregsUnidad < maxPreguntas && (
                                        <td
                                            className="ec-matriz__celda-vacia-fill"
                                            colSpan={maxPreguntas - totalPregsUnidad}
                                        />
                                    )}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <p className="ec-matriz__hint">
                Pasa el mouse sobre una celda para ver el detalle del ítem y su promedio.
            </p>

            {/* ============================================================ */}
            {/* DETALLE POR UNIDAD E ÍTEM — Barras VERTICALES Recharts       */}
            {/* ============================================================ */}
            <div className="ec-detalle-wrapper">
                <h3 className="ec-detalle__title">Detalle por Unidad e Ítem</h3>

                {unidades.map((u) => {
                    const items = itemsPorUnidad[u.id_unid_tem] || [];

                    const promediosItems = items
                        .map((it) => calcularPromedioItem(it.celdas))
                        .filter((p) => p !== null);

                    const promedioUnidad = promediosItems.length > 0
                        ? Math.round(
                            promediosItems.reduce((acc, p) => acc + p, 0) /
                                promediosItems.length
                        )
                        : null;

                    const rubUnidad = getRubrica(promedioUnidad);

                    const chartData = items.map((it, idx) => {
                        const prom = calcularPromedioItem(it.celdas);
                        return {
                            nombre: `Item ${idx + 1}`,
                            nombreCompleto: it.nombreItem,
                            valor: prom,
                            preguntas: it.celdas.length,
                            indice: idx + 1,
                        };
                    });

                    const alturaGrafico = 320;

                    return (
                        <div key={u.id_unid_tem} className="ec-detalle-unidad">
                            <div className="ec-detalle-unidad__header">
                                <div className="ec-detalle-unidad__info">
                                    <span className="ec-detalle-unidad__num">{u.orden}</span>
                                    <span className="ec-detalle-unidad__nombre">{u.nombreUT}</span>
                                </div>
                                <div
                                    className="ec-detalle-unidad__prom"
                                    style={{ color: rubUnidad.color }}
                                >
                                    <span className="ec-detalle-unidad__prom-valor">
                                        {promedioUnidad !== null ? `${promedioUnidad}%` : '—'}
                                    </span>
                                    <span
                                        className="ec-detalle-unidad__prom-nivel"
                                        style={{
                                            background: `${rubUnidad.color}22`,
                                            borderColor: rubUnidad.color,
                                            color: rubUnidad.color,
                                        }}
                                    >
                                        {rubUnidad.nivel}
                                    </span>
                                </div>
                            </div>

                            {items.length === 0 ? (
                                <p className="ec-detalle-vacio">Sin ítems registrados</p>
                            ) : (
                                <div
                                    className="ec-detalle-recharts"
                                    style={{ width: '100%', height: alturaGrafico }}
                                >
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={chartData}
                                            margin={{ top: 30, right: 20, left: 0, bottom: 20 }}
                                        >
                                            <CartesianGrid
                                                strokeDasharray="3 3"
                                                stroke="#eaecf0"
                                                vertical={false}
                                            />
                                            <XAxis
                                                dataKey="nombre"
                                                tick={{ fontSize: 12, fill: '#344054', fontWeight: 600 }}
                                                axisLine={{ stroke: '#d0d5dd' }}
                                                tickLine={false}
                                                interval={0}
                                            />
                                            <YAxis
                                                domain={[0, 100]}
                                                ticks={[0, 25, 50, 75, 100]}
                                                tick={{ fontSize: 11, fill: '#667085' }}
                                                axisLine={false}
                                                tickLine={false}
                                                label={{
                                                    value: '% Promedio',
                                                    angle: -90,
                                                    position: 'insideLeft',
                                                    style: { fontSize: 11, fill: '#667085' },
                                                }}
                                            />
                                            <Tooltip
                                                content={<TooltipItem />}
                                                cursor={{ fill: 'rgba(124, 58, 237, 0.05)' }}
                                            />

                                            {promedioUnidad !== null && (
                                                <ReferenceLine
                                                    y={promedioUnidad}
                                                    stroke="#7c3aed"
                                                    strokeDasharray="4 4"
                                                    strokeWidth={1.5}
                                                    label={{
                                                        value: `Prom: ${promedioUnidad}%`,
                                                        position: 'insideTopRight',
                                                        fill: '#7c3aed',
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                    }}
                                                />
                                            )}

                                            <Bar dataKey="valor" radius={[6, 6, 0, 0]} maxBarSize={56}>
                                                {chartData.map((entry, i) => (
                                                    <Cell
                                                        key={i}
                                                        fill={getRubrica(entry.valor).color}
                                                    />
                                                ))}
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default ReporteClaseTab;