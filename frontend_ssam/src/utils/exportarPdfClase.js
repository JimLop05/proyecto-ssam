// frontend_ssam/src/utils/exportarPdfClase.js
// ============================================================
// Genera un PDF técnico de estadísticas de una clase
// ============================================================

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RUBRICA, getRubrica } from './rubrica';

// Convertir HEX a RGB (para jsPDF)
const hexToRgb = (hex) => {
    if (!hex) return [37, 99, 235]; // fallback azul
    const clean = hex.replace('#', '');
    return [
        parseInt(clean.substring(0, 2), 16),
        parseInt(clean.substring(2, 4), 16),
        parseInt(clean.substring(4, 6), 16),
    ];
};

// Formatear fecha
const fmtFecha = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });
};

// ============================================================
// Helper: cargar imagen desde URL y devolver base64
// ============================================================
const cargarImagenBase64 = (url) => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = reject;
        img.src = url;
    });
};

export const exportarPdfClase = async (idClase, api) => {
    // 1. Traer datos del backend
    const res = await api.get(`/clases/${idClase}/exportar-datos`);
    if (!res.data.success) {
        throw new Error(res.data.message || 'Error al obtener datos');
    }

    const {
        institucional,
        clase,
        gestion,
        configuracion,
        resumen,
        matriz,
        fecha_generacion,
    } = res.data.data;

    // 2. Preparar documento A4 vertical
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const colorPrimario = hexToRgb(configuracion.color_primario || '#2563eb');

    let y = margin;

    // ============================================================
    // ENCABEZADO CON LOGO
    // ============================================================
    let logoBase64 = null;
    try {
        logoBase64 = await cargarImagenBase64('/LogoSSAM.png');
    } catch (e) {
        console.warn('No se pudo cargar el logo:', e);
    }

    doc.setFillColor(...colorPrimario);
    doc.rect(0, 0, pageWidth, 32, 'F');

    let textoX = margin;
    if (logoBase64) {
        try {
            // Logo a la izquierda (16x16 mm), centrado verticalmente en el header (32mm alto)
            doc.addImage(logoBase64, 'PNG', margin, 8, 16, 16);
            textoX = margin + 20;
        } catch (e) {
            console.warn('Error dibujando logo:', e);
        }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('REPORTE TÉCNICO DE CLASE', textoX, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(configuracion.nombre_plataforma || 'SSAM', textoX, 24);

    doc.setFontSize(8);
    doc.text(`Generado: ${fmtFecha(fecha_generacion)}`, pageWidth - margin, 24, { align: 'right' });

    y = 40;

    // ============================================================
    // DATOS INSTITUCIONALES (compactos)
    // ============================================================
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('DATOS INSTITUCIONALES', margin, y);
    y += 2;

    doc.setDrawColor(...colorPrimario);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    const maestroNombre = `${institucional.maestro_nombre || ''} ${institucional.maestro_apellido1 || ''} ${institucional.maestro_apellido2 || ''}`.trim();
    const gestionTexto = gestion ? String(gestion.anio) : '—';

    const instData = [
        ['Maestro:', maestroNombre, 'Unidad Educativa:', institucional.ue_nombre || '—'],
        ['Especialidad:', institucional.maestro_especialidad || '—', 'Distrito:', institucional.distrito_nombre || '—'],
        ['Categoría:', institucional.maestro_categoria || '—', 'Departamento:', institucional.departamento_nombre || '—'],
        ['Gestión:', gestionTexto, 'Período:', clase.periodo || '—'],
    ];

    autoTable(doc, {
        startY: y,
        body: instData,
        theme: 'grid',
        styles: {
            fontSize: 8,
            cellPadding: 2,
            textColor: [51, 65, 85],
            valign: 'middle',
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
        },
        columnStyles: {
            0: { fontStyle: 'bold', cellWidth: 26, textColor: [30, 41, 59], fillColor: [248, 250, 252] },
            1: { cellWidth: 60 },
            2: { fontStyle: 'bold', cellWidth: 32, textColor: [30, 41, 59], fillColor: [248, 250, 252] },
            3: { cellWidth: 'auto' },
        },
        margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 6;

    // ============================================================
    // DATOS DE LA CLASE
    // ============================================================
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text('DATOS DE LA CLASE', margin, y);
    y += 2;
    doc.setDrawColor(...colorPrimario);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    const rub = getRubrica(resumen.promedio_clase);

    const claseData = [
        ['Nombre de la clase', clase.nombre_clase || '—'],
        ['Grado', clase.nombre_grado || '—'],
        ['Asignatura', clase.nombre_asignatura || '—'],
        ['Período', clase.periodo || '—'],
        ['Estado', clase.estado_clase || '—'],
        ['Aforo', String(resumen.aforo || 0)],
        ['Inscritos', `${resumen.inscritos} (${resumen.aforo > 0 ? Math.round((resumen.inscritos / resumen.aforo) * 100) : 0}% de ocupación)`],
        ['Estudiantes evaluados', `${resumen.estudiantes_con_intentos} / ${resumen.inscritos}`],
        ['Unidades temáticas', String(resumen.total_unidades)],
        ['Promedio general', resumen.promedio_clase !== null ? `${resumen.promedio_clase}% · ${rub.nivel}` : 'Sin evaluar'],
    ];

    autoTable(doc, {
        startY: y,
        body: claseData,
        theme: 'plain',
        styles: { fontSize: 9, cellPadding: 1.5, textColor: [51, 65, 85] },
        columnStyles: {
            0: { fontStyle: 'bold', cellWidth: 50, textColor: [30, 41, 59] },
            1: { cellWidth: 'auto' },
        },
        margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 6;

    // ============================================================
    // TABLA DETALLE POR UNIDAD E ÍTEM (con celdas combinadas)
    // ============================================================
    if (y > pageHeight - 60) {
        doc.addPage();
        y = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 41, 59);
    doc.text('RENDIMIENTO POR UNIDAD E ÍTEM', margin, y);
    y += 2;
    doc.setDrawColor(...colorPrimario);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    // Agrupar celdas por unidad → ítem (igual que en ReporteClaseTab)
    const itemsPorUnidad = {};
    matriz.celdas.forEach((c) => {
        if (!itemsPorUnidad[c.id_unid_tem]) itemsPorUnidad[c.id_unid_tem] = {};
        if (!itemsPorUnidad[c.id_unid_tem][c.id_item]) {
            itemsPorUnidad[c.id_unid_tem][c.id_item] = {
                id_item: c.id_item,
                nombreItem: c.nombreItem || 'Sin ítem',
                celdas: [],
            };
        }
        itemsPorUnidad[c.id_unid_tem][c.id_item].celdas.push(c);
    });

    const calcularPromedioItem = (celdasItem) => {
        const conDatos = celdasItem.filter((c) => c.promedio !== null && c.promedio !== undefined);
        if (conDatos.length === 0) return null;
        const suma = conDatos.reduce((acc, c) => acc + Number(c.promedio), 0);
        return Math.round(suma / conDatos.length);
    };

    const detalleBody = [];

    matriz.unidades.forEach((u) => {
        const items = Object.values(itemsPorUnidad[u.id_unid_tem] || {});
        const proms = items.map((it) => calcularPromedioItem(it.celdas)).filter((p) => p !== null);
        const promUnidad = proms.length > 0 ? Math.round(proms.reduce((a, p) => a + p, 0) / proms.length) : null;
        const rubU = getRubrica(promUnidad);

        if (items.length === 0) {
            detalleBody.push([
                { content: `U${u.orden} · ${u.nombreUT}`, rowSpan: 1, styles: { valign: 'middle', fontStyle: 'bold', fillColor: [248, 250, 252] } },
                { content: 'Sin ítems registrados', colSpan: 4, styles: { fontStyle: 'italic', textColor: [148, 163, 184] } },
            ]);
            return;
        }

        // Primera fila de la unidad → rowSpan = items.length + 1 (por la fila de promedio)
        const totalFilas = items.length + 1;

        items.forEach((it, idx) => {
            const prom = calcularPromedioItem(it.celdas);
            const rubI = getRubrica(prom);
            const fila = [];

            // Columna 1: Unidad (solo en la primera fila, con rowSpan)
            if (idx === 0) {
                fila.push({
                    content: `U${u.orden}\n${u.nombreUT}`,
                    rowSpan: totalFilas,
                    styles: {
                        valign: 'middle',
                        halign: 'left',
                        fontStyle: 'bold',
                        textColor: [30, 41, 59],
                        fillColor: [248, 250, 252],
                    },
                });
            }

            // Columna 2: Ítem
            fila.push({
                content: it.nombreItem,
                styles: { valign: 'middle' },
            });

            // Columna 3: Preguntas
            fila.push({
                content: String(it.celdas.length),
                styles: { halign: 'center', valign: 'middle' },
            });

            // Columna 4: Promedio
            fila.push({
                content: prom !== null ? `${prom}%` : '—',
                styles: {
                    halign: 'center',
                    valign: 'middle',
                    fontStyle: 'bold',
                    textColor: prom !== null ? hexToRgb(rubI.color) : [148, 163, 184],
                },
            });

            // Columna 5: Nivel
            fila.push({
                content: prom !== null ? rubI.nivel : 'Sin evaluar',
                styles: { halign: 'center', valign: 'middle' },
            });

            detalleBody.push(fila);
        });

        // Fila de PROMEDIO UNIDAD (con background gris)
        detalleBody.push([
            {
                content: `PROMEDIO UNIDAD ${u.orden}`,
                colSpan: 3,
                styles: {
                    fontStyle: 'bold',
                    fillColor: [241, 245, 249],
                    textColor: [30, 41, 59],
                    halign: 'right',
                },
            },
            {
                content: promUnidad !== null ? `${promUnidad}%` : '—',
                styles: {
                    fontStyle: 'bold',
                    fillColor: [241, 245, 249],
                    textColor: promUnidad !== null ? hexToRgb(rubU.color) : [148, 163, 184],
                    halign: 'center',
                },
            },
            {
                content: rubU.nivel,
                styles: {
                    fontStyle: 'bold',
                    fillColor: [241, 245, 249],
                    textColor: [30, 41, 59],
                    halign: 'center',
                },
            },
        ]);
    });

    autoTable(doc, {
        startY: y,
        head: [['Unidad Temática', 'Ítem', 'Pregs.', 'Promedio', 'Nivel']],
        body: detalleBody,
        theme: 'grid',
        styles: {
            fontSize: 8,
            cellPadding: 2,
            textColor: [51, 65, 85],
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
            overflow: 'linebreak',
            valign: 'middle',
        },
        headStyles: {
            fillColor: colorPrimario,
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 9,
            halign: 'center',
        },
        columnStyles: {
            0: { cellWidth: 48 },
            1: { cellWidth: 62 },
            2: { cellWidth: 16, halign: 'center' },
            3: { cellWidth: 24, halign: 'center' },
            4: { cellWidth: 'auto', halign: 'center' },
        },
        margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 6;

    // ============================================================
    // LEYENDA DE RÚBRICA
    // ============================================================
    if (y > pageHeight - 40) {
        doc.addPage();
        y = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text('LEYENDA DE RÚBRICA', margin, y);
    y += 4;

    RUBRICA.forEach((r) => {
        const rgb = hexToRgb(r.color);
        doc.setFillColor(...rgb);
        doc.rect(margin, y - 3, 4, 4, 'F');
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(`${r.nivel} (${r.min}–${r.max})`, margin + 6, y);
        y += 5;
    });

    // ============================================================
    // PIE DE PÁGINA (sin paginación)
    // ============================================================
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setDrawColor(200, 200, 200);
        doc.setLineWidth(0.3);
        doc.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text(
            `${configuracion.nombre_plataforma || 'SSAM'} · Reporte generado automáticamente`,
            margin,
            pageHeight - 10
        );
    }

    // ============================================================
    // FIRMA DEL MAESTRO
    // ============================================================
    doc.setPage(totalPages);
    const firmaY = pageHeight - 40;
    doc.setDrawColor(100, 100, 100);
    doc.setLineWidth(0.3);
    doc.line(margin + 20, firmaY, margin + 80, firmaY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text('Firma del Maestro', margin + 30, firmaY + 5);

    // ============================================================
    // DESCARGAR PDF
    // ============================================================
    const nombreArchivo = `Reporte_${(clase.nombre_clase || 'Clase').replace(/\s+/g, '_')}_${new Date().getTime()}.pdf`;
    doc.save(nombreArchivo);
};