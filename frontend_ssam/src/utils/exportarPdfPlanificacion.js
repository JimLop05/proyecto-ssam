// frontend_ssam/src/utils/exportarPdfPlanificacion.js
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const hexToRgb = (hex) => {
    if (!hex) return [37, 99, 235];
    const clean = hex.replace('#', '');
    return [
        parseInt(clean.substring(0, 2), 16),
        parseInt(clean.substring(2, 4), 16),
        parseInt(clean.substring(4, 6), 16),
    ];
};

const fmtFecha = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
    });
};

// Corrección de bug de zona horaria y formato (ej: "26 oct")
const fmtFechaCorta = (iso) => {
    if (!iso) return '—';
    
    // Extraemos YYYY-MM-DD directamente para evitar conversiones de zona horaria
    const datePart = iso.split('T')[0]; 
    const [year, month, day] = datePart.split('-');
    
    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const mesNombre = meses[parseInt(month, 10) - 1];
    
    return `${day} ${mesNombre}`;
};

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

export const exportarPdfPlanificacion = async ({
    user,
    claseSeleccionada,
    trimestres,
    itemsAsignados,
    items,
    unidadesTematicas,
    colorPrimarioHex = '#2563eb',
}) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const colorPrimario = hexToRgb(colorPrimarioHex);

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
            doc.addImage(logoBase64, 'PNG', margin, 8, 16, 16);
            textoX = margin + 20;
        } catch (e) {
            console.warn('Error dibujando logo:', e);
        }
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text('PLANIFICACIÓN DE GESTIÓN', textoX, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Sistema de Seguimiento y Rendimiento Académico', textoX, 24);

    doc.setFontSize(8);
    doc.text(`Generado: ${fmtFecha(new Date())}`, pageWidth - margin, 24, { align: 'right' });

    y = 40;

    // ============================================================
    // DATOS INSTITUCIONALES (Compactos)
    // ============================================================
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('DATOS GENERALES', margin, y);
    y += 2;

    doc.setDrawColor(...colorPrimario);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    const nombreMaestro = user ? [user.nombre, user.apellido1, user.apellido2].filter(Boolean).join(' ') : '—';
    const nombreUE = claseSeleccionada?.nombre_ue || claseSeleccionada?.nombreUE || claseSeleccionada?.nombreue || `UE #${claseSeleccionada?.id_ue || '—'}`;
    const gestionTexto = String(new Date().getFullYear());

    const instData = [
        ['Maestro:', nombreMaestro, 'Unidad Educativa:', nombreUE],
        ['Clase:', claseSeleccionada?.nombrec || '—', 'Grado:', claseSeleccionada?.nombre_grado || '—'],
        ['Asignatura:', claseSeleccionada?.nombre_asignatura || '—', 'Gestión:', gestionTexto],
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

    y = doc.lastAutoTable.finalY + 8;

    // ============================================================
    // HELPERS PARA LA PLANIFICACIÓN
    // ============================================================
    const obtenerItem = (itemId) => items.find((i) => i.id_item === itemId);
    const obtenerUnidadDeItem = (itemId) => {
        return unidadesTematicas.find((u) => u.items?.some((i) => i.id_item === itemId));
    };

    const obtenerFilasSemana = (semanaId) => {
        const itemIds = itemsAsignados[semanaId] || [];
        const filas = [];
        itemIds.forEach((itemId) => {
            const unidad = obtenerUnidadDeItem(itemId);
            const item = obtenerItem(itemId);
            if (!unidad || !item) return;
            filas.push({
                unidad: unidad.nombreut,
                item: item.nombreitem,
            });
        });
        return filas;
    };

    // ============================================================
    // RECORRER TRIMESTRES
    // ============================================================
    trimestres.forEach((trimestre, idxTrimestre) => {
        const semanasConItems = (trimestre.semanas || []).filter(
            (s) => (itemsAsignados[s.id_semana] || []).length > 0
        );

        if (semanasConItems.length === 0) return; // Omitir trimestres vacíos

        // Verificar si hay espacio en la página actual
        if (y > pageHeight - 50) {
            doc.addPage();
            y = margin;
        }

        // Título del Trimestre
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(`TRIMESTRE ${idxTrimestre + 1}`, margin, y);
        
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        // CAMBIO: Usamos guion en lugar de flecha
        const rango = `${fmtFechaCorta(trimestre.fecha_inicio)} - ${fmtFechaCorta(trimestre.fecha_fin)}`;
        doc.text(`(${rango})`, margin + 30, y);
        
        y += 3;

        const bodyTable = [];
        
        semanasConItems.forEach((semana) => {
            const filas = obtenerFilasSemana(semana.id_semana);
            const totalFilas = filas.length;

            if (totalFilas === 0) return;

            filas.forEach((fila, idx) => {
                const filaData = [];
                
                // Semana y fechas con rowSpan (solo en la primera fila de esa semana)
                if (idx === 0) {
                    filaData.push({
                        content: `S${semana.numero_semana}`,
                        rowSpan: totalFilas,
                        styles: { valign: 'middle', halign: 'center', fontStyle: 'bold', fillColor: [248, 250, 252] },
                    });
                    filaData.push({
                        // CAMBIO: Usamos guion en lugar de flecha
                        content: `${fmtFechaCorta(semana.dia_inicio)} - ${fmtFechaCorta(semana.dia_fin)}`,
                        rowSpan: totalFilas,
                        styles: { valign: 'middle', halign: 'center', fontSize: 7 },
                    });
                }

                // Unidad y Contenido
                filaData.push({ content: fila.unidad, styles: { valign: 'middle', fontSize: 7.5 } });
                filaData.push({ content: fila.item, styles: { valign: 'middle', fontSize: 7.5 } });

                bodyTable.push(filaData);
            });
        });

        autoTable(doc, {
            startY: y,
            head: [['Sem.', 'Fechas', 'Unidad Temática', 'Contenido']],
            body: bodyTable,
            theme: 'grid',
            styles: {
                fontSize: 8,
                cellPadding: 1.5,
                textColor: [51, 65, 85],
                lineColor: [226, 232, 240],
                lineWidth: 0.2,
                overflow: 'linebreak',
            },
            headStyles: {
                fillColor: [241, 245, 249],
                textColor: [30, 41, 59],
                fontStyle: 'bold',
                fontSize: 8.5,
                halign: 'center',
            },
            columnStyles: {
                0: { cellWidth: 14 },
                1: { cellWidth: 26 },
                2: { cellWidth: 60 },
                3: { cellWidth: 'auto' },
            },
            margin: { left: margin, right: margin },
        });

        y = doc.lastAutoTable.finalY + 8;
    });

    // ============================================================
    // PIE DE PÁGINA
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
        doc.text('SSAM · Planificación generada automáticamente', margin, pageHeight - 10);
    }

    // ============================================================
    // FIRMAS
    // ============================================================
    // Si el último bloque quedó muy abajo, agregar página nueva para las firmas
    if (y > pageHeight - 50) {
        doc.addPage();
        y = margin;
    } else {
        y = Math.max(y + 20, pageHeight - 50);
    }

    doc.setDrawColor(100, 100, 100);
    doc.setLineWidth(0.3);
    
    // Firma Maestro
    doc.line(margin + 10, y, margin + 70, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(50, 50, 50);
    doc.text(nombreMaestro, margin + 40, y + 4, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Maestro(a)', margin + 40, y + 8, { align: 'center' });

    // Firma Director
    doc.line(pageWidth - margin - 70, y, pageWidth - margin - 10, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('_________________________', pageWidth - margin - 40, y + 4, { align: 'center' }); // Espacio para firma
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Director(a) de UE', pageWidth - margin - 40, y + 8, { align: 'center' });

    // ============================================================
    // DESCARGAR
    // ============================================================
    const nombreArchivo = `Planificacion_${(claseSeleccionada?.nombrec || 'Clase').replace(/\s+/g, '_')}_${new Date().getTime()}.pdf`;
    doc.save(nombreArchivo);
};