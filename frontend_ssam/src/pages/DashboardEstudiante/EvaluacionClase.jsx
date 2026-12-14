/* frontend_ssam/src/pages/DashboardEstudiante/EvaluacionClase.jsx */
// ============================================================
// VISTA INTERNA DE UNA CLASE (ESTUDIANTE)
// Muestra info de la clase + unidades temáticas en cards 3D
// ============================================================

import { useState, useEffect } from 'react';
import api from '../../api/axios';
import './EvaluacionClase.css';
import DebugPreguntas from './DebugPreguntas'; // TEMPORAL
import { ArrowLeft, AlertCircle, Crown } from 'lucide-react';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer
} from 'recharts';

// Paleta rotativa para las cards
const COLORES_MOSAICO = [
    'verde', 'azul', 'naranja', 'morado', 'rojo', 'turquesa', 'amarillo', 'rosa',
];

// ============================================================
// Tooltip flotante con el gráfico de líneas (evolución)
// ============================================================
function TooltipIntentos({ intentos }) {
    if (!intentos || intentos.length === 0) return null;

    // Mapeamos los intentos a un formato para el gráfico
    const dataGrafico = intentos.map((nota, index) => ({
        intento: `Intento ${index + 1}`,
        puntaje: typeof nota === 'object' ? nota.nota : nota,
    }));

    // Lógica para el emoji
    let emoji = null;
    if (dataGrafico.length >= 2) {
        const ultimo = dataGrafico[dataGrafico.length - 1].puntaje;
        const anterior = dataGrafico[dataGrafico.length - 2].puntaje;
        
        if (ultimo > anterior) {
            emoji = '😉'; // Mejoró
        } else if (ultimo < anterior) {
            emoji = '🫤'; // Empeoró
        }
    }

    return (
        <div className="card-tooltip-flotante">
            <div className="tooltip-header-flex">
                <p className="tooltip-titulo">Evolución</p>
                {emoji && <span className="tooltip-emoji-pop">{emoji}</span>}
            </div>
            
            <div className="tooltip-grafico-wrapper">
                <ResponsiveContainer width="100%" height={160}>
                    <LineChart data={dataGrafico} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#d4af37" opacity={0.15} vertical={false} />
                        <XAxis 
                            dataKey="intento" 
                            tick={{ fill: '#d4af37', fontSize: 9, fontWeight: 600 }} 
                            axisLine={{ stroke: '#d4af37', opacity: 0.3 }}
                            tickLine={false}
                        />
                        <YAxis 
                            domain={[0, 100]} 
                            tick={{ fill: '#888', fontSize: 9 }} 
                            axisLine={false}
                            tickLine={false}
                        />
                        <RechartsTooltip 
                            contentStyle={{ 
                                backgroundColor: '#1f2937', 
                                border: '1px solid #d4af37', 
                                borderRadius: '8px',
                                fontSize: '12px',
                                color: '#fff'
                            }}
                            itemStyle={{ color: '#d4af37', fontWeight: 'bold' }}
                            cursor={{ stroke: '#d4af37', strokeWidth: 1, strokeDasharray: '3 3' }}
                        />
                        <Line 
                            type="monotone" 
                            dataKey="puntaje" 
                            stroke="#d4af37" 
                            strokeWidth={3}
                            dot={{ r: 4, fill: '#111827', stroke: '#d4af37', strokeWidth: 2 }}
                            activeDot={{ r: 6, fill: '#d4af37', stroke: '#fff', strokeWidth: 2 }}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
            <div className="tooltip-footer">
                <span>Último: <strong>{dataGrafico[dataGrafico.length - 1].puntaje}%</strong></span>
            </div>
        </div>
    );
}

// ============================================================
// Componente Principal
// ============================================================
function EvaluacionClase({ idClase, volver, onIniciarUnidad }) {
    const [detalle, setDetalle] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [debugTipo, setDebugTipo] = useState(null); 
    const [unidadPendiente, setUnidadPendiente] = useState(null);

    useEffect(() => {
        cargarDetalle();
    }, [idClase]);

    const cargarDetalle = async () => {
        try {
            const res = await api.get(`/estudiante/clase/${idClase}`);
            if (res.data.success) {
                setDetalle(res.data.data);
            } else {
                setError(res.data.message || 'Error al cargar la clase');
            }
        } catch (err) {
            console.error('Error al cargar detalle:', err);
            setError(err.response?.data?.message || 'Error al conectar con el servidor');
        } finally {
            setLoading(false);
        }
    };

    const handleClickUnidad = (unidad) => {
        setUnidadPendiente(unidad);
    };

    const cancelarInicio = () => {
        setUnidadPendiente(null);
    };

    const confirmarInicio = () => {
        if (unidadPendiente && onIniciarUnidad) {
            const unidad = unidadPendiente;
            setUnidadPendiente(null);
            onIniciarUnidad(unidad);
        }
    };

    if (loading) {
        return (
            <div className="section">
                <div className="loading-inline">
                    <div className="loading-spinner"></div>
                    <p>Cargando información de la clase...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="section">
                <div className="section-header">
                    <div className="section-header-simple">
                        <h2>Error</h2>
                        <p className="section-subtitle">No se pudo cargar la información</p>
                    </div>
                    <button className="btn-volver" onClick={volver}>
                        <ArrowLeft size={16} /> Volver
                    </button>
                </div>
                <p className="empty-message">{error}</p>
            </div>
        );
    }

    const { clase, unidades, suspendido_en_clase } = detalle;

    const unidadesFiltradas = unidades.filter(
        (u) => !u.nombreut.toLowerCase().includes('laboratorio')
    );

    const totalUnidades = unidadesFiltradas.length;
    const unidadesIniciadas = unidadesFiltradas.filter((u) => (u.evalua?.nro_intentos || 0) > 0).length;
    const unidadesDominadas = unidadesFiltradas.filter((u) => Number(u.evalua?.nota_promedio) === 100).length;

    const notasValidas = unidadesFiltradas
        .map((u) => Number(u.evalua?.nota_promedio))
        .filter((n) => !isNaN(n) && n > 0);

    const promedioGeneral = notasValidas.length > 0
        ? Math.round(notasValidas.reduce((a, b) => a + b, 0) / notasValidas.length)
        : null;

    if (debugTipo) {
        return (
            <DebugPreguntas idClase={idClase} tipo={debugTipo} volver={() => setDebugTipo(null)} />
        );
    }

    return (
        <div className="section clase-detalle-estudiante">
            <div className="section-header">
                <div className="section-header-simple">
                    <h2>{clase.nombrec}</h2>
                    <p className="section-subtitle">Detalle de la clase y unidades temáticas</p>
                </div>
                <div className="header-actions">
                    <button className="btn-volver" onClick={volver}>
                        <ArrowLeft size={16} /> Volver
                    </button>
                </div>
            </div>

            {suspendido_en_clase && (
                <div className="aviso-suspendido">
                    <AlertCircle size={20} />
                    <div>
                        <strong>Estás suspendido en esta clase</strong>
                        <p>Contacta a tu maestro para más información. No puedes rendir pruebas por el momento.</p>
                    </div>
                </div>
            )}

            <div className="info-clase-grid">
                <div className="info-item"><label>Asignatura</label><p>{clase.asignatura || 'N/A'}</p></div>
                <div className="info-item"><label>Grado</label><p>{clase.grado || 'N/A'}</p></div>
                <div className="info-item"><label>Maestro</label><p>{clase.maestro || 'No asignado'}</p></div>
                <div className="info-item"><label>Unidad Educativa</label><p>{clase.unidad_educativa || 'N/A'}</p></div>
                <div className="info-item"><label>Gestión</label><p>{clase.periodo || 'N/A'}</p></div>
                <div className="info-item"><label>Estado</label><p><span className="estado-badge activo">{clase.estado_clase}</span></p></div>
            </div>

            <div className="resumen-stats">
                <div className="resumen-stats__item">
                    <span className="resumen-stats__label">Unidades</span>
                    <span className="resumen-stats__valor">{totalUnidades}</span>
                </div>
                <div className="resumen-stats__item">
                    <span className="resumen-stats__label">Iniciadas</span>
                    <span className="resumen-stats__valor resumen-stats__valor--iniciadas">{unidadesIniciadas}</span>
                </div>
                <div className="resumen-stats__item">
                    <span className="resumen-stats__label">Dominadas</span>
                    <span className="resumen-stats__valor resumen-stats__valor--dominadas">{unidadesDominadas}</span>
                </div>
                <div className="resumen-stats__item">
                    <span className="resumen-stats__label">Promedio general</span>
                    <span className="resumen-stats__valor resumen-stats__valor--promedio">
                        {promedioGeneral !== null ? `${promedioGeneral}%` : '—'}
                    </span>
                </div>
            </div>

            <div className="unidades-section">
                <h3 className="unidades-titulo">Unidades Temáticas</h3>

                {unidadesFiltradas.length === 0 ? (
                    <p className="empty-message">Esta clase aún no tiene unidades temáticas asignadas.</p>
                ) : (
                    <div className="unidades-grid-3d">
                        {unidadesFiltradas.map((unidad, index) => {
                            const colorClase = COLORES_MOSAICO[index % COLORES_MOSAICO.length];
                            const intentos = unidad.evalua?.nro_intentos || 0;
                            const notaPromedio = Number(unidad.evalua?.nota_promedio);

                            const iniciada = intentos > 0;
                            const dominada = !isNaN(notaPromedio) && notaPromedio === 100;

                            let estadoClase = 'card-unidad--bloqueada';
                            if (dominada) estadoClase = 'card-unidad--dorada';
                            else if (iniciada) estadoClase = `card-unidad--${colorClase}`;

                            // NOTA: Si tu backend no manda un array de intentos en 'unidad.evalua.intentos_historial', 
                            // aquí generamos un mock temporal para que se vea el diseño.
                            const historialIntentos = unidad.evalua?.intentos_historial || 
                                (iniciada ? Array.from({ length: intentos }, () => Math.floor(Math.random() * 60) + 40) : []);

                            return (
                                <div
                                    key={unidad.id_unid_tem}
                                    className={`card-unidad ${estadoClase} ${suspendido_en_clase ? 'card-unidad--suspendida' : ''}`}
                                    onClick={() => !suspendido_en_clase && handleClickUnidad(unidad)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if ((e.key === 'Enter' || e.key === ' ') && !suspendido_en_clase) {
                                            e.preventDefault();
                                            handleClickUnidad(unidad);
                                        }
                                    }}
                                >
                                    {/* CORONA GANADA */}
                                    {dominada && (
                                        <div className="card-unidad__corona">
                                            <Crown size={24} fill="#fbbf24" color="#d97706" />
                                        </div>
                                    )}

                                    {iniciada && (
                                        <span className="card-unidad__badge">
                                            {intentos} {intentos === 1 ? 'intento' : 'intentos'}
                                        </span>
                                    )}

                                    <div className="card-unidad__circulo">
                                        <span className="card-unidad__numero">{index + 1}</span>
                                    </div>

                                    <h4 className="card-unidad__nombre">{unidad.nombreut}</h4>

                                    <span className="card-unidad__sombra" />

                                    {/* TOOLTIP CON GRÁFICO DE LÍNEAS (Solo si tiene intentos) */}
                                    {iniciada && (
                                        <TooltipIntentos intentos={historialIntentos} />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ===== MODAL CONFIRMAR INICIO ===== */}
            {unidadPendiente && (
                <div className="modal-overlay" onClick={cancelarInicio}>
                    <div className="modal-content modal-confirmar" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Comenzar la prueba</h3>
                            <button className="modal-close" onClick={cancelarInicio}>×</button>
                        </div>
                        <div className="modal-body-confirmar">
                            <p className="modal-pregunta">¿Estás seguro que deseas comenzar la prueba de esta unidad?</p>
                            <div className="modal-unidad-info">
                                <span className="modal-unidad-label">Unidad:</span>
                                <span className="modal-unidad-nombre">{unidadPendiente.nombreut}</span>
                            </div>
                        </div>
                        <div className="form-actions">
                            <button type="button" className="btn-cancelar" onClick={cancelarInicio}>Cancelar</button>
                            <button type="button" className="btn-guardar" onClick={confirmarInicio}>Sí, comenzar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default EvaluacionClase;