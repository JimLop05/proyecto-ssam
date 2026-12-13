/* frontend_ssam/src/pages/DashboardSubDirDep/IndiceRiesgoSubDir.jsx */
// ============================================================
// ÍNDICE DE RIESGO EDUCATIVO (IRE) — Subdirector · v2
// Incluye: KPIs, bar chart comparativo, filtros, tabla,
//          modal con radar chart + desglose + recomendación
// ============================================================

import { useState, useEffect, useMemo } from 'react';
import {
    Target, AlertTriangle, CheckCircle2, Info, Loader2, AlertCircle,
    TrendingUp, Users, BookOpen, BarChart3, MapPin, School, ArrowLeft,
    Search, X, ArrowUp, ArrowDown, Minus
} from 'lucide-react';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, Cell, ReferenceLine,
    RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
    Legend
} from 'recharts';
import api from '../../api/axios';
import './IndiceRiesgoSubDir.css';

// ============================================================
// Utilidades
// ============================================================
const fmt = (v, sufijo = '') => (v === null || v === undefined) ? '—' : `${v}${sufijo}`;

function getNivelMeta(ire) {
    if (ire === null || ire === undefined) return {
        label: 'Sin datos', color: '#94a3b8', bg: '#94a3b820', icon: Info
    };
    if (ire <= 20) return {
        label: 'Estable', color: '#10b981', bg: '#10b98120', icon: CheckCircle2
    };
    if (ire <= 45) return {
        label: 'En observación', color: '#f59e0b', bg: '#f59e0b20', icon: AlertTriangle
    };
    if (ire <= 70) return {
        label: 'En riesgo', color: '#f97316', bg: '#f9731620', icon: AlertTriangle
    };
    return {
        label: 'Crítico', color: '#ef4444', bg: '#ef444420', icon: AlertCircle
    };
}

// ============================================================
// Interpretación de cada componente del IRE
// ============================================================
function interpretarRendimiento(valor, promedio) {
    if (valor === null) return {
        nivel: 'Sin datos', color: '#94a3b8', icon: '⚪',
        explicacion: 'No hay evaluaciones registradas para calcular este componente.',
        accion: 'Verificar que los docentes estén registrando evaluaciones en la plataforma.',
    };
    if (valor <= 20) return {
        nivel: 'Bajo', color: '#10b981', icon: '🟢',
        explicacion: `El promedio del distrito es ${fmt(promedio, '%')}, cercano al umbral de aprobación (51%). El riesgo es bajo porque los estudiantes están próximos a alcanzar el nivel mínimo.`,
        accion: 'Mantener el monitoreo rutinario y reforzar los temas con menor desempeño.',
    };
    if (valor <= 40) return {
        nivel: 'Moderado', color: '#f59e0b', icon: '🟡',
        explicacion: `El promedio del distrito es ${fmt(promedio, '%')}, por debajo del umbral de aprobación (51%). El riesgo es moderado porque hay margen de mejora con intervención focalizada.`,
        accion: 'Identificar las unidades temáticas con menor rendimiento y aplicar refuerzo pedagógico.',
    };
    if (valor <= 60) return {
        nivel: 'Alto', color: '#f97316', icon: '🟠',
        explicacion: `El promedio del distrito es ${fmt(promedio, '%')}, muy por debajo del umbral de aprobación (51%). El riesgo es alto porque la mayoría de estudiantes no alcanza el nivel mínimo.`,
        accion: 'Intervención pedagógica urgente: revisar metodología, materiales y estrategias de enseñanza.',
    };
    return {
        nivel: 'Crítico', color: '#ef4444', icon: '🔴',
        explicacion: `El promedio del distrito es ${fmt(promedio, '%')}, críticamente bajo respecto al umbral de aprobación (51%). El riesgo es crítico porque hay un problema estructural de aprendizaje.`,
        accion: 'Reestructurar la estrategia de enseñanza, capacitar docentes y considerar nivelación de estudiantes.',
    };
}

function interpretarParticipacion(valor, conIntentos, inscritos) {
    if (valor === null) return {
        nivel: 'Sin datos', color: '#94a3b8', icon: '⚪',
        explicacion: 'No hay estudiantes inscritos o no se han registrado intentos.',
        accion: 'Verificar las inscripciones y el acceso de los estudiantes a la plataforma.',
    };
    if (valor <= 20) return {
        nivel: 'Bajo', color: '#10b981', icon: '🟢',
        explicacion: `El ${fmt(100 - valor, '%')} de los estudiantes inscritos participó (${conIntentos}/${inscritos}). La participación es alta y refleja buen engagement.`,
        accion: 'Mantener las estrategias de motivación y reconocimiento.',
    };
    if (valor <= 40) return {
        nivel: 'Moderado', color: '#f59e0b', icon: '🟡',
        explicacion: `El ${fmt(100 - valor, '%')} de los estudiantes inscritos participó (${conIntentos}/${inscritos}). Hay un segmento que no está interactuando con el sistema.`,
        accion: 'Identificar a los estudiantes inactivos e incentivarlos a participar.',
    };
    if (valor <= 60) return {
        nivel: 'Alto', color: '#f97316', icon: '🟠',
        explicacion: `Solo el ${fmt(100 - valor, '%')} de los estudiantes inscritos participó (${conIntentos}/${inscritos}). Más de la mitad está fuera del sistema de evaluación.`,
        accion: 'Campaña de engagement: comunicar la importancia de las evaluaciones y facilitar el acceso.',
    };
    return {
        nivel: 'Crítico', color: '#ef4444', icon: '🔴',
        explicacion: `Solo el ${fmt(100 - valor, '%')} de los estudiantes inscritos participó (${conIntentos}/${inscritos}). La mayoría no está siendo evaluada.`,
        accion: 'Revisar causas de inactividad (acceso, motivación, problemas técnicos) y tomar acciones inmediatas.',
    };
}

function interpretarCobertura(valor, detalle) {
    if (valor === null) return {
        nivel: 'Sin datos', color: '#94a3b8', icon: '⚪',
        explicacion: 'No hay planificaciones registradas para este distrito.',
        accion: 'Verificar que los docentes estén registrando planificaciones en la plataforma.',
    };

    const pctAvance = detalle?.pct_avance ?? null;
    const pctDesfase = detalle?.pct_desfase ?? null;

    let extra = '';
    if (pctAvance !== null && pctDesfase !== null) {
        extra = ` Avance del grado actual: ${fmt(pctAvance, '%')}. Desfase curricular (uso de grados inferiores): ${fmt(pctDesfase, '%')}.`;
    }

    if (valor <= 20) return {
        nivel: 'Bajo', color: '#10b981', icon: '🟢',
        explicacion: `La cobertura curricular es adecuada.${extra}`,
        accion: 'Mantener el ritmo de planificación y revisar que el desfase sea intencional (nivelación).',
    };
    if (valor <= 40) return {
        nivel: 'Moderado', color: '#f59e0b', icon: '🟡',
        explicacion: `La cobertura curricular presenta algunas brechas.${extra}`,
        accion: 'Revisar la planificación docente y priorizar las unidades no trabajadas.',
    };
    if (valor <= 60) return {
        nivel: 'Alto', color: '#f97316', icon: '🟠',
        explicacion: `La cobertura curricular tiene brechas significativas.${extra}`,
        accion: 'Reunión con docentes para revisar planificación, avance y desfase curricular.',
    };
    return {
        nivel: 'Crítico', color: '#ef4444', icon: '🔴',
        explicacion: `La cobertura curricular es crítica.${extra}`,
        accion: 'Intervención curricular urgente: reestructurar la planificación del distrito.',
    };
}

function interpretarBrecha(valor, promedioDistrito, promedioDepto) {
    if (valor === null) return {
        nivel: 'Sin datos', color: '#94a3b8', icon: '⚪',
        explicacion: 'No hay suficientes distritos con datos para calcular la brecha.',
        accion: 'Fomentar la participación de otros distritos para tener referencia comparativa.',
    };
    if (valor <= 20) return {
        nivel: 'Bajo', color: '#10b981', icon: '🟢',
        explicacion: `El rendimiento del distrito (${fmt(promedioDistrito, '%')}) está alineado con el promedio departamental (${fmt(promedioDepto, '%')}). No hay brecha significativa.`,
        accion: 'Mantener las estrategias actuales y compartir buenas prácticas con otros distritos.',
    };
    if (valor <= 40) return {
        nivel: 'Moderado', color: '#f59e0b', icon: '🟡',
        explicacion: `El rendimiento del distrito (${fmt(promedioDistrito, '%')}) está por debajo del promedio departamental (${fmt(promedioDepto, '%')}). Existe una brecha moderada.`,
        accion: 'Analizar causas de la brecha y considerar apoyo de distritos con mejor desempeño.',
    };
    if (valor <= 60) return {
        nivel: 'Alto', color: '#f97316', icon: '🟠',
        explicacion: `El rendimiento del distrito (${fmt(promedioDistrito, '%')}) está significativamente por debajo del promedio departamental (${fmt(promedioDepto, '%')}). La brecha es alta.`,
        accion: 'Intervención focalizada: revisar recursos, metodología y contexto socioeducativo.',
    };
    return {
        nivel: 'Crítico', color: '#ef4444', icon: '🔴',
        explicacion: `El rendimiento del distrito (${fmt(promedioDistrito, '%')}) está críticamente por debajo del promedio departamental (${fmt(promedioDepto, '%')}). La inequidad es severa.`,
        accion: 'Plan de choque: intervención inmediata con apoyo del nivel central.',
    };
}

// ============================================================
// Nueva función de recomendación con explicaciones
// ============================================================
function generarRecomendacion(item, promedioDepto) {
    if (item.ire === null) {
        return {
            diagnostico: 'Sin datos suficientes para un diagnóstico completo.',
            componentes: [],
            prioridades: [],
        };
    }

    const { rendimiento, participacion, cobertura, brecha } = item.desglose;
    const metricas = item.metricas;

    // Interpretar cada componente
    const interp = {
        rendimiento: interpretarRendimiento(rendimiento.valor, metricas.promedio),
        participacion: interpretarParticipacion(
            participacion.valor,
            metricas.estudiantes_con_intentos,
            metricas.total_inscritos
        ),
        cobertura: interpretarCobertura(cobertura.valor, cobertura.detalle),
        brecha: interpretarBrecha(brecha.valor, metricas.promedio, promedioDepto),
    };

    // Diagnóstico general
    const meta = getNivelMeta(item.ire);
    const factores = [];
    if (rendimiento.valor !== null && rendimiento.valor > 40) factores.push('rendimiento');
    if (participacion.valor !== null && participacion.valor > 50) factores.push('participación');
    if (cobertura.valor !== null && cobertura.valor > 50) factores.push('cobertura');
    if (brecha.valor !== null && brecha.valor > 30) factores.push('brecha');

    let diagnostico = `El ${item.nombre} tiene un IRE de ${item.ire} (${meta.label}). `;
    if (factores.length === 0) {
        diagnostico += 'Los cuatro componentes del índice están en rangos aceptables.';
    } else {
        diagnostico += `Los principales factores de riesgo son: ${factores.join(', ')}.`;
    }

    // Prioridades (componentes ordenados por riesgo desc)
    const componentesConValor = [
        { key: 'rendimiento', label: 'Rendimiento académico', valor: rendimiento.valor, ...interp.rendimiento },
        { key: 'participacion', label: 'Participación estudiantil', valor: participacion.valor, ...interp.participacion },
        { key: 'cobertura', label: 'Cobertura curricular', valor: cobertura.valor, ...interp.cobertura },
        { key: 'brecha', label: 'Brecha vs departamento', valor: brecha.valor, ...interp.brecha },
    ].filter(c => c.valor !== null);

    const prioridades = [...componentesConValor]
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 3)
        .map((c, i) => ({
            orden: i + 1,
            label: c.label,
            valor: c.valor,
            nivel: c.nivel,
            color: c.color,
        }));

    return {
        diagnostico,
        componentes: componentesConValor,
        prioridades,
    };
}

// ============================================================
// Componente principal
// ============================================================
function IndiceRiesgoSubDir() {
    const [nivel, setNivel] = useState('distrito');
    const [idDistritoSeleccionado, setIdDistritoSeleccionado] = useState(null);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [itemSeleccionado, setItemSeleccionado] = useState(null);

    // Filtros
    const [busqueda, setBusqueda] = useState('');
    const [filtroNivel, setFiltroNivel] = useState('todos');

    useEffect(() => {
        cargar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nivel, idDistritoSeleccionado]);

    // Resetear filtros al cambiar nivel
    useEffect(() => {
        setBusqueda('');
        setFiltroNivel('todos');
    }, [nivel, idDistritoSeleccionado]);

    const cargar = async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            params.append('nivel', nivel);
            if (nivel === 'ue' && idDistritoSeleccionado) {
                params.append('id_distrito', idDistritoSeleccionado);
            }
            const res = await api.get(`/subdirector/ire?${params.toString()}`);
            if (res.data.success) {
                setData(res.data.data);
            } else {
                setError(res.data.message || 'Error al cargar IRE');
            }
        } catch (err) {
            console.error('Error en IRE:', err);
            setError(err.response?.data?.message || 'Error al conectar con el servidor');
        } finally {
            setLoading(false);
        }
    };

    const distritosConDatos = useMemo(() => {
        if (nivel !== 'distrito' || !data?.items) return [];
        return data.items.filter(i => i.ire !== null);
    }, [data, nivel]);

    // Items filtrados
    const itemsFiltrados = useMemo(() => {
        if (!data?.items) return [];
        let filtered = data.items;

        if (busqueda.trim()) {
            const q = busqueda.toLowerCase();
            filtered = filtered.filter(i =>
                (i.nombre || '').toLowerCase().includes(q) ||
                (i.codigo || '').toLowerCase().includes(q)
            );
        }

        if (filtroNivel !== 'todos') {
            filtered = filtered.filter(i => {
                if (filtroNivel === 'sindatos') return i.ire === null;
                if (i.ire === null) return false;
                if (filtroNivel === 'estable') return i.ire <= 20;
                if (filtroNivel === 'observacion') return i.ire > 20 && i.ire <= 45;
                if (filtroNivel === 'riesgo') return i.ire > 45 && i.ire <= 70;
                if (filtroNivel === 'critico') return i.ire > 70;
                return true;
            });
        }
        return filtered;
    }, [data, busqueda, filtroNivel]);

    // Data para el bar chart comparativo (solo con datos)
    const chartData = useMemo(() => {
        if (!data?.items) return [];
        return data.items
            .filter(i => i.ire !== null)
            .map(i => ({
                nombre: i.nombre.length > 22 ? i.nombre.slice(0, 22) + '…' : i.nombre,
                nombreCompleto: i.nombre,
                ire: i.ire,
                color: getNivelMeta(i.ire).color,
                id: i.id,
                item: i,
            }))
            .sort((a, b) => b.ire - a.ire);
    }, [data]);

    const handleCambiarAUe = (idDistrito) => {
        setIdDistritoSeleccionado(idDistrito);
        setNivel('ue');
        setItemSeleccionado(null);
    };

    const handleVolverADistritos = () => {
        setIdDistritoSeleccionado(null);
        setNivel('distrito');
        setItemSeleccionado(null);
    };

    if (loading) {
        return (
            <div className="section ire-container">
                <div className="ire-loading">
                    <Loader2 className="dm-spin" size={32} />
                    <p>Calculando Índice de Riesgo Educativo...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="section ire-container">
                <div className="ire-error">
                    <AlertCircle size={24} />
                    <p>{error}</p>
                </div>
            </div>
        );
    }

    if (!data) return null;

    const { resumen, items, departamento } = data;

    // Contadores por filtro
    const contadores = {
        todos: items.length,
        estable: items.filter(i => i.ire !== null && i.ire <= 20).length,
        observacion: items.filter(i => i.ire !== null && i.ire > 20 && i.ire <= 45).length,
        riesgo: items.filter(i => i.ire !== null && i.ire > 45 && i.ire <= 70).length,
        critico: items.filter(i => i.ire !== null && i.ire > 70).length,
        sindatos: items.filter(i => i.ire === null).length,
    };

    return (
        <div className="section ire-container">
            {/* ===== HEADER ===== */}
            <div className="ire-header">
                <div className="ire-header__left">
                    <div className="ire-header__icon">
                        <Target size={26} />
                    </div>
                    <div>
                        <h2 className="ire-header__title">Índice de Riesgo Educativo</h2>
                        <p className="ire-header__subtitle">
                            {departamento} · Gestión {data.gestion} · Análisis compuesto de 4 dimensiones
                        </p>
                    </div>
                </div>

                {nivel === 'ue' && (
                    <button className="btn-volver-ire" onClick={handleVolverADistritos}>
                        <ArrowLeft size={16} />
                        Volver a Distritos
                    </button>
                )}
            </div>

            {/* ===== KPIs ===== */}
            <div className="ire-kpis">
                <div className="ire-kpi ire-kpi--primary">
                    <div className="ire-kpi__label">IRE Promedio</div>
                    <div
                        className="ire-kpi__value"
                        style={{ color: getNivelMeta(resumen.ire_promedio).color }}
                    >
                        {fmt(resumen.ire_promedio)}
                    </div>
                    <div
                        className="ire-kpi__nivel"
                        style={{
                            background: getNivelMeta(resumen.ire_promedio).bg,
                            color: getNivelMeta(resumen.ire_promedio).color,
                        }}
                    >
                        {resumen.nivel_promedio}
                    </div>
                </div>

                <div className="ire-kpi">
                    <div className="ire-kpi__label">Con datos</div>
                    <div className="ire-kpi__value">
                        {resumen.con_datos}
                        <span className="ire-kpi__value-sub">/{resumen.total_entidades}</span>
                    </div>
                    <div className="ire-kpi__hint">
                        {nivel === 'distrito' ? 'distritos' : 'UE'} con datos suficientes
                    </div>
                </div>

                <div className="ire-kpi">
                    <div className="ire-kpi__label">Promedio Depto</div>
                    <div className="ire-kpi__value">
                        {fmt(resumen.promedio_departamento, '%')}
                    </div>
                    <div className="ire-kpi__hint">Rendimiento global</div>
                </div>

                <div className="ire-kpi">
                    <div className="ire-kpi__label">Distribución</div>
                    <div className="ire-kpi__distribucion">
                        <span className="ire-pill" style={{ background: '#10b98120', color: '#10b981' }}>
                            🟢 {resumen.distribucion.estable}
                        </span>
                        <span className="ire-pill" style={{ background: '#f59e0b20', color: '#f59e0b' }}>
                            🟡 {resumen.distribucion.observacion}
                        </span>
                        <span className="ire-pill" style={{ background: '#f9731620', color: '#f97316' }}>
                            🟠 {resumen.distribucion.riesgo}
                        </span>
                        <span className="ire-pill" style={{ background: '#ef444420', color: '#ef4444' }}>
                            🔴 {resumen.distribucion.critico}
                        </span>
                    </div>
                </div>
            </div>

            {/* ===== BAR CHART COMPARATIVO ===== */}
            {chartData.length >= 2 && (
                <div className="ire-compare-card">
                    <div className="ire-compare-header">
                        <h3 className="ire-compare-title">
                            <BarChart3 size={18} />
                            Comparativa de IRE — {nivel === 'distrito' ? 'Distritos' : 'UE'} con datos
                        </h3>
                        <p className="ire-compare-subtitle">
                            Mayor IRE = mayor riesgo. Click en una barra para ver detalle.
                        </p>
                    </div>
                    <div className="ire-compare-chart">
                        <ResponsiveContainer width="100%" height={Math.max(220, chartData.length * 42)}>
                            <BarChart
                                data={chartData}
                                layout="vertical"
                                margin={{ top: 10, right: 40, left: 10, bottom: 10 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" stroke="#eaecf0" horizontal={false} />
                                <XAxis
                                    type="number"
                                    domain={[0, 100]}
                                    ticks={[0, 20, 45, 70, 100]}
                                    tick={{ fontSize: 11, fill: '#667085' }}
                                    axisLine={{ stroke: '#d0d5dd' }}
                                    tickLine={false}
                                />
                                <YAxis
                                    dataKey="nombre"
                                    type="category"
                                    width={180}
                                    tick={{ fontSize: 12, fill: '#344054', fontWeight: 600 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    cursor={{ fill: 'rgba(124, 58, 237, 0.05)' }}
                                    content={({ active, payload }) => {
                                        if (!active || !payload || !payload.length) return null;
                                        const d = payload[0].payload;
                                        const meta = getNivelMeta(d.ire);
                                        return (
                                            <div className="grafico-tooltip">
                                                <p className="grafico-tooltip__titulo">{d.nombreCompleto}</p>
                                                <p className="grafico-tooltip__valor" style={{ color: meta.color }}>
                                                    IRE: {d.ire}
                                                    <span className="grafico-tooltip__nivel"> · {meta.label}</span>
                                                </p>
                                                <p className="grafico-tooltip__detalle">Click para ver detalle</p>
                                            </div>
                                        );
                                    }}
                                />
                                <ReferenceLine
                                    x={resumen.ire_promedio}
                                    stroke="#7c3aed"
                                    strokeDasharray="4 4"
                                    strokeWidth={1.5}
                                    label={{
                                        value: `Prom: ${fmt(resumen.ire_promedio)}`,
                                        position: 'top',
                                        fill: '#7c3aed',
                                        fontSize: 10,
                                        fontWeight: 700,
                                    }}
                                />
                                <Bar
                                    dataKey="ire"
                                    radius={[0, 6, 6, 0]}
                                    maxBarSize={32}
                                    onClick={(data) => {
                                        if (data?.item) setItemSeleccionado(data.item);
                                    }}
                                    style={{ cursor: 'pointer' }}
                                >
                                    {chartData.map((entry, i) => (
                                        <Cell key={i} fill={entry.color} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            {/* ===== TABS DE NIVEL ===== */}
            <div className="ire-tabs">
                <button
                    className={`ire-tab ${nivel === 'distrito' ? 'active' : ''}`}
                    onClick={() => {
                        setNivel('distrito');
                        setIdDistritoSeleccionado(null);
                        setItemSeleccionado(null);
                    }}
                >
                    <MapPin size={16} />
                    Distritos
                </button>
                <button
                    className={`ire-tab ${nivel === 'ue' ? 'active' : ''}`}
                    onClick={() => {
                        if (distritosConDatos.length === 0) return;
                        if (!idDistritoSeleccionado) {
                            setIdDistritoSeleccionado(distritosConDatos[0].id);
                        }
                        setNivel('ue');
                    }}
                    disabled={distritosConDatos.length === 0}
                    title={distritosConDatos.length === 0 ? 'No hay distritos con datos' : ''}
                >
                    <School size={16} />
                    Unidades Educativas
                </button>
            </div>

            {/* ===== SELECTOR DE DISTRITO (solo en nivel UE) ===== */}
            {nivel === 'ue' && (
                <div className="ire-selector-distrito">
                    <label>Distrito:</label>
                    <select
                        value={idDistritoSeleccionado || ''}
                        onChange={(e) => {
                            setIdDistritoSeleccionado(Number(e.target.value));
                            setItemSeleccionado(null);
                        }}
                    >
                        {distritosConDatos.map(d => (
                            <option key={d.id} value={d.id}>
                                {d.nombre} (IRE: {fmt(d.ire)})
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {/* ===== FILTROS ===== */}
            <div className="ire-filtros">
                <div className="ire-busqueda">
                    <Search size={16} />
                    <input
                        type="text"
                        placeholder={`Buscar ${nivel === 'distrito' ? 'distrito' : 'UE'}...`}
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                    {busqueda && (
                        <button onClick={() => setBusqueda('')} className="ire-busqueda-clear">
                            <X size={14} />
                        </button>
                    )}
                </div>

                <div className="ire-chips">
                    <button
                        className={`ire-chip ${filtroNivel === 'todos' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('todos')}
                    >
                        Todos <span className="ire-chip-count">{contadores.todos}</span>
                    </button>
                    <button
                        className={`ire-chip ${filtroNivel === 'estable' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('estable')}
                        style={{ '--chip-color': '#10b981' }}
                    >
                        🟢 Estable <span className="ire-chip-count">{contadores.estable}</span>
                    </button>
                    <button
                        className={`ire-chip ${filtroNivel === 'observacion' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('observacion')}
                        style={{ '--chip-color': '#f59e0b' }}
                    >
                        🟡 Observación <span className="ire-chip-count">{contadores.observacion}</span>
                    </button>
                    <button
                        className={`ire-chip ${filtroNivel === 'riesgo' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('riesgo')}
                        style={{ '--chip-color': '#f97316' }}
                    >
                        🟠 Riesgo <span className="ire-chip-count">{contadores.riesgo}</span>
                    </button>
                    <button
                        className={`ire-chip ${filtroNivel === 'critico' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('critico')}
                        style={{ '--chip-color': '#ef4444' }}
                    >
                        🔴 Crítico <span className="ire-chip-count">{contadores.critico}</span>
                    </button>
                    <button
                        className={`ire-chip ${filtroNivel === 'sindatos' ? 'active' : ''}`}
                        onClick={() => setFiltroNivel('sindatos')}
                        style={{ '--chip-color': '#94a3b8' }}
                    >
                        ⚪ Sin datos <span className="ire-chip-count">{contadores.sindatos}</span>
                    </button>
                </div>
            </div>

            {/* ===== TABLA ===== */}
            <div className="ire-table-wrapper">
                <table className="ire-table">
                    <thead>
                        <tr>
                            <th>{nivel === 'distrito' ? 'Distrito' : 'Unidad Educativa'}</th>
                            <th className="num">IRE</th>
                            <th className="num">vs Depto</th>
                            <th>Nivel</th>
                            <th className="num">Promedio</th>
                            <th className="num">Participación</th>
                            <th className="num">Cobertura</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        {itemsFiltrados.length === 0 && (
                            <tr>
                                <td colSpan="8" className="ire-td-empty">
                                    No se encontraron resultados con los filtros aplicados.
                                </td>
                            </tr>
                        )}
                        {itemsFiltrados.map((item) => {
                            const meta = getNivelMeta(item.ire);
                            const Icon = meta.icon;
                            const tieneDatos = item.ire !== null;

                            // Delta vs depto
                            let delta = null;
                            if (tieneDatos && resumen.ire_promedio !== null) {
                                delta = Math.round((item.ire - resumen.ire_promedio) * 10) / 10;
                            }
                            const deltaMeta = delta === null ? null :
                                delta < -2 ? { icon: ArrowDown, color: '#10b981', label: 'Mejor' } :
                                delta > 2 ? { icon: ArrowUp, color: '#ef4444', label: 'Peor' } :
                                { icon: Minus, color: '#94a3b8', label: 'Similar' };

                            return (
                                <tr
                                    key={item.id}
                                    className={!tieneDatos ? 'ire-row--sindatos' : ''}
                                >
                                    <td className="ire-td-nombre">
                                        <span className="ire-nombre">{item.nombre}</span>
                                        {item.codigo && (
                                            <span className="ire-codigo">{item.codigo}</span>
                                        )}
                                    </td>
                                    <td className="num">
                                        <span
                                            className="ire-ire-badge"
                                            style={{ color: meta.color, background: meta.bg }}
                                        >
                                            {fmt(item.ire)}
                                        </span>
                                    </td>
                                    <td className="num">
                                        {delta !== null ? (
                                            <span
                                                className="ire-delta"
                                                style={{ color: deltaMeta.color }}
                                                title={deltaMeta.label}
                                            >
                                                <deltaMeta.icon size={12} />
                                                {delta > 0 ? '+' : ''}{delta}
                                            </span>
                                        ) : (
                                            <span className="ire-delta-empty">—</span>
                                        )}
                                    </td>
                                    <td>
                                        <span
                                            className="ire-nivel-chip"
                                            style={{ color: meta.color, background: meta.bg }}
                                        >
                                            <Icon size={12} />
                                            {item.nivel}
                                        </span>
                                    </td>
                                    <td className="num">
                                        {fmt(item.metricas.promedio, '%')}
                                    </td>
                                    <td className="num">
                                        {fmt(item.metricas.pct_participacion, '%')}
                                    </td>
                                    <td className="num">
                                        {item.desglose.cobertura.detalle?.pct_avance !== undefined
                                            ? fmt(item.desglose.cobertura.detalle.pct_avance, '%')
                                            : '—'}
                                    </td>
                                    <td className="ire-td-actions">
                                        {tieneDatos && (
                                            <>
                                                <button
                                                    className="ire-btn-detalle"
                                                    onClick={() => setItemSeleccionado(item)}
                                                >
                                                    Ver detalle
                                                </button>
                                                {nivel === 'distrito' && (
                                                    <button
                                                        className="ire-btn-ue"
                                                        onClick={() => handleCambiarAUe(item.id)}
                                                        title="Ver UE de este distrito"
                                                    >
                                                        <School size={14} />
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {/* ===== MODAL DE DETALLE ===== */}
            {itemSeleccionado && (
                <DetalleIREModal
                    item={itemSeleccionado}
                    nivel={nivel}
                    promedioDepto={resumen.promedio_departamento}
                    onClose={() => setItemSeleccionado(null)}
                />
            )}
        </div>
    );
}

// ============================================================
// Modal de detalle con RADAR CHART
// ============================================================
function DetalleIREModal({ item, nivel, promedioDepto, onClose }) {
    const meta = getNivelMeta(item.ire);

    // Data del radar: estado invertido (100 - riesgo) → área grande = bueno
    const radarData = [
        {
            componente: 'Rendimiento',
            estado: item.desglose.rendimiento.valor !== null
                ? Math.round((100 - item.desglose.rendimiento.valor) * 10) / 10
                : 0,
            riesgo: item.desglose.rendimiento.valor,
            fullMark: 100,
        },
        {
            componente: 'Participación',
            estado: item.desglose.participacion.valor !== null
                ? Math.round((100 - item.desglose.participacion.valor) * 10) / 10
                : 0,
            riesgo: item.desglose.participacion.valor,
            fullMark: 100,
        },
        {
            componente: 'Cobertura',
            estado: item.desglose.cobertura.valor !== null
                ? Math.round((100 - item.desglose.cobertura.valor) * 10) / 10
                : 0,
            riesgo: item.desglose.cobertura.valor,
            fullMark: 100,
        },
        {
            componente: 'Brecha',
            estado: item.desglose.brecha.valor !== null
                ? Math.round((100 - item.desglose.brecha.valor) * 10) / 10
                : 0,
            riesgo: item.desglose.brecha.valor,
            fullMark: 100,
        },
    ];

    return (
        <div className="ire-modal-overlay" onClick={onClose}>
            <div className="ire-modal" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="ire-modal__header">
                    <div>
                        <h3 className="ire-modal__title">{item.nombre}</h3>
                        <p className="ire-modal__subtitle">
                            {nivel === 'distrito' ? 'Distrito' : 'Unidad Educativa'} · IRE {fmt(item.ire)}
                        </p>
                    </div>
                    <button className="ire-modal__close" onClick={onClose}>×</button>
                </div>

                {/* Nivel badge */}
                <div
                    className="ire-modal__nivel-big"
                    style={{ background: meta.bg, color: meta.color }}
                >
                    {item.nivel}
                </div>

                {/* Radar + Desglose (2 columnas) */}
                <div className="ire-modal__radar-grid">
                    {/* Radar */}
                    <div className="ire-modal__radar">
                        <h4 className="ire-modal__section-title">
                            <BarChart3 size={16} />
                            Perfil de estado
                        </h4>
                        <ResponsiveContainer width="100%" height={260}>
                            <RadarChart data={radarData} outerRadius="75%">
                                <PolarGrid stroke="#e2e8f0" />
                                <PolarAngleAxis
                                    dataKey="componente"
                                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
                                />
                                <PolarRadiusAxis
                                    domain={[0, 100]}
                                    tick={{ fontSize: 9, fill: '#94a3b8' }}
                                    tickCount={5}
                                    axisLine={false}
                                />
                                <Radar
                                    name="Estado"
                                    dataKey="estado"
                                    stroke={meta.color}
                                    fill={meta.color}
                                    fillOpacity={0.35}
                                    strokeWidth={2}
                                />
                                <Tooltip
                                    content={({ active, payload }) => {
                                        if (!active || !payload || !payload.length) return null;
                                        const d = payload[0].payload;
                                        return (
                                            <div className="grafico-tooltip">
                                                <p className="grafico-tooltip__titulo">{d.componente}</p>
                                                <p className="grafico-tooltip__valor">
                                                    Estado: {d.estado} / 100
                                                </p>
                                                <p className="grafico-tooltip__detalle">
                                                    Riesgo: {d.riesgo !== null ? d.riesgo : '—'}
                                                </p>
                                            </div>
                                        );
                                    }}
                                />
                            </RadarChart>
                        </ResponsiveContainer>
                        <p className="ire-modal__radar-hint">
                            Área más grande = mejor estado. Cobertura hacia el centro indica rezago.
                        </p>
                    </div>

                    {/* Desglose */}
                    <div className="ire-modal__desglose">
                        <h4 className="ire-modal__section-title">
                            <TrendingUp size={16} />
                            Desglose de componentes
                        </h4>
                        <ComponenteBarra
                            label="Rendimiento"
                            peso="40%"
                            valor={item.desglose.rendimiento.valor}
                            icon={TrendingUp}
                            color="#3b82f6"
                        />
                        <ComponenteBarra
                            label="Participación"
                            peso="20%"
                            valor={item.desglose.participacion.valor}
                            icon={Users}
                            color="#8b5cf6"
                        />
                        <ComponenteBarra
                            label="Cobertura"
                            peso="25%"
                            valor={item.desglose.cobertura.valor}
                            icon={BookOpen}
                            color="#f59e0b"
                            detalle={item.desglose.cobertura.detalle}
                        />
                        <ComponenteBarra
                            label="Brecha"
                            peso="15%"
                            valor={item.desglose.brecha.valor}
                            icon={AlertTriangle}
                            color="#ef4444"
                        />
                    </div>
                </div>

                {/* Métricas crudas */}
                <div className="ire-modal__section">
                    <h4 className="ire-modal__section-title">
                        <Info size={16} />
                        Métricas crudas
                    </h4>
                    <div className="ire-modal__metricas-grid">
                        <MetricaItem label="Promedio" valor={fmt(item.metricas.promedio, '%')} />
                        <MetricaItem
                            label="Participación"
                            valor={`${item.metricas.estudiantes_con_intentos}/${item.metricas.total_inscritos}`}
                        />
                        <MetricaItem
                            label="Unidades planificadas"
                            valor={`${item.metricas.unidades_planificadas}/8`}
                        />
                        <MetricaItem
                            label="Items planificados"
                            valor={item.metricas.total_items_planificados}
                        />
                        <MetricaItem
                            label="Items de grados inferiores"
                            valor={item.metricas.items_grado_inferior}
                        />
                        {item.desglose.cobertura.detalle?.pct_desfase !== undefined && (
                            <MetricaItem
                                label="% Desfase curricular"
                                valor={fmt(item.desglose.cobertura.detalle.pct_desfase, '%')}
                            />
                        )}
                    </div>
                </div>

                {/* Recomendación detallada */}
                <div className="ire-modal__section ire-modal__recomendacion">
                    <h4 className="ire-modal__section-title">
                        <AlertCircle size={16} />
                        Diagnóstico y recomendaciones
                    </h4>

                    {(() => {
                        const rec = generarRecomendacion(item, promedioDepto);
                        return (
                            <>
                                {/* Diagnóstico general */}
                                <div className="ire-rec-diagnostico">
                                    <p>{rec.diagnostico}</p>
                                </div>

                                {/* Análisis por componente */}
                                {rec.componentes.length > 0 && (
                                    <div className="ire-rec-componentes">
                                        <h5 className="ire-rec-subtitle">Análisis por componente</h5>
                                        {rec.componentes.map((comp) => (
                                            <div key={comp.key} className="ire-rec-comp">
                                                <div className="ire-rec-comp__head">
                                                    <div className="ire-rec-comp__title">
                                                        <span className="ire-rec-comp__dot" style={{ background: comp.color }} />
                                                        <strong>{comp.label}</strong>
                                                        <span className="ire-rec-comp__valor" style={{ color: comp.color }}>
                                                            {comp.valor} / 100
                                                        </span>
                                                        <span
                                                            className="ire-rec-comp__nivel"
                                                            style={{ background: `${comp.color}20`, color: comp.color }}
                                                        >
                                                            {comp.nivel}
                                                        </span>
                                                    </div>
                                                </div>
                                                <p className="ire-rec-comp__explicacion">{comp.explicacion}</p>
                                                <p className="ire-rec-comp__accion">
                                                    <strong>→ Acción sugerida:</strong> {comp.accion}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Prioridades */}
                                {rec.prioridades.length > 0 && (
                                    <div className="ire-rec-prioridades">
                                        <h5 className="ire-rec-subtitle">Prioridades de intervención</h5>
                                        <ol className="ire-rec-prioridades-list">
                                            {rec.prioridades.map((p) => (
                                                <li key={p.orden}>
                                                    <span
                                                        className="ire-rec-prioridad-dot"
                                                        style={{ background: p.color }}
                                                    />
                                                    <strong>{p.label}</strong>
                                                    <span className="ire-rec-prioridad-valor" style={{ color: p.color }}>
                                                        ({p.valor})
                                                    </span>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>
                                )}
                            </>
                        );
                    })()}
                </div>
                            </div>
                        </div>
                    );
                }

function ComponenteBarra({ label, peso, valor, icon: Icon, color, detalle }) {
    const pct = valor !== null ? Math.min(100, valor) : 0;
    return (
        <div className="ire-comp">
            <div className="ire-comp__head">
                <div className="ire-comp__label">
                    <Icon size={14} style={{ color }} />
                    <span>{label}</span>
                    <span className="ire-comp__peso">({peso})</span>
                </div>
                <span className="ire-comp__valor" style={{ color }}>
                    {fmt(valor)}
                </span>
            </div>
            <div className="ire-comp__track">
                <div
                    className="ire-comp__fill"
                    style={{ width: `${pct}%`, background: color }}
                />
            </div>
            {detalle && (
                <div className="ire-comp__detalle">
                    {detalle.pct_avance !== undefined && (
                        <span>Avance: <strong>{fmt(detalle.pct_avance, '%')}</strong></span>
                    )}
                    {detalle.pct_desfase !== undefined && (
                        <span>Desfase: <strong>{fmt(detalle.pct_desfase, '%')}</strong></span>
                    )}
                </div>
            )}
        </div>
    );
}

function MetricaItem({ label, valor }) {
    return (
        <div className="ire-metrica">
            <span className="ire-metrica__label">{label}</span>
            <span className="ire-metrica__valor">{valor}</span>
        </div>
    );
}

export default IndiceRiesgoSubDir;