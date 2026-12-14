// frontend_ssam/src/utils/exportarPdfIRE.js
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
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: 'long', year: 'numeric' });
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

const getNivelMeta = (ire) => {
    if (ire === null || ire === undefined) return { label: 'Sin datos', color: '#94a3b8' };
    if (ire <= 20) return { label: 'Estable', color: '#10b981' };
    if (ire <= 45) return { label: 'En observación', color: '#f59e0b' };
    if (ire <= 70) return { label: 'En riesgo', color: '#f97316' };
    return { label: 'Crítico', color: '#ef4444' };
};

export const exportarPdfIRE = async ({
    data,
    nivel,
    nombreUsuario = 'Subdirector(a)',
    colorPrimarioHex = '#7c3aed',
}) => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    const colorPrimario = hexToRgb(colorPrimarioHex);

    let y = margin;

    // ============================================================
    // ENCABEZADO
    // ============================================================
    let logoBase64 = null;
    try {
        logoBase64 = await cargarImagenBase64('/LogoSSAM.png');
    } catch (e) {}

    doc.setFillColor(...colorPrimario);
    doc.rect(0, 0, pageWidth, 28, 'F');

    let textoX = margin;
    if (logoBase64) {
        try {
            doc.addImage(logoBase64, 'PNG', margin, 6, 16, 16);
            textoX = margin + 20;
        } catch (e) {}
    }

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('ÍNDICE DE RIESGO EDUCATIVO (IRE)', textoX, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Reporte de ${nivel === 'distrito' ? 'Distritos' : 'Unidades Educativas'} · ${data.departamento} · Gestión ${data.gestion}`, textoX, 21);

    doc.setFontSize(8);
    doc.text(`Generado: ${fmtFecha(new Date())}`, pageWidth - margin, 21, { align: 'right' });

    y = 36;

    // ============================================================
    // RESUMEN EJECUTIVO
    // ============================================================
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('RESUMEN EJECUTIVO', margin, y);
    y += 2;

    doc.setDrawColor(...colorPrimario);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    const instData = [
        ['Responsable:', nombreUsuario, 'IRE Promedio:', `${data.resumen.ire_promedio || '—'} (${data.resumen.nivel_promedio})`],
        ['Departamento:', data.departamento, 'Promedio Depto:', `${data.resumen.promedio_departamento || '—'}%`],
        ['Entidades Evaluadas:', `${data.resumen.con_datos} de ${data.resumen.total_entidades}`, '', ''],
    ];

    autoTable(doc, {
        startY: y,
        body: instData,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2, textColor: [51, 65, 85], valign: 'middle', lineColor: [226, 232, 240], lineWidth: 0.2 },
        columnStyles: {
            0: { fontStyle: 'bold', cellWidth: 35, fillColor: [248, 250, 252] },
            1: { cellWidth: 60 },
            2: { fontStyle: 'bold', cellWidth: 35, fillColor: [248, 250, 252] },
            3: { cellWidth: 'auto' },
        },
        margin: { left: margin, right: margin },
    });

    y = doc.lastAutoTable.finalY + 8;

    // ============================================================
    // TABLA PRINCIPAL (Sin código)
    // ============================================================
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('DETALLE POR ENTIDAD', margin, y);
    y += 2;
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    const itemsOrdenados = [...data.items].sort((a, b) => {
        if (a.ire === null && b.ire === null) return 0;
        if (a.ire === null) return 1;
        if (b.ire === null) return -1;
        return b.ire - a.ire;
    });

    const bodyTable = itemsOrdenados.map((item) => {
        return [
            item.nombre, // Solo el nombre, sin código
            item.ire !== null ? String(item.ire) : '—',
            item.nivel || 'Sin datos',
            item.metricas.promedio !== null ? `${item.metricas.promedio}%` : '—',
            item.metricas.pct_participacion !== null ? `${item.metricas.pct_participacion}%` : '—',
            item.desglose.cobertura.detalle?.pct_avance !== undefined 
                ? `${item.desglose.cobertura.detalle.pct_avance}%` 
                : '—',
            item.desglose.brecha.valor !== null ? String(item.desglose.brecha.valor) : '—'
        ];
    });

    autoTable(doc, {
        startY: y,
        head: [[
            nivel === 'distrito' ? 'Distrito' : 'Unidad Educativa',
            'IRE',
            'Nivel',
            'Rendimiento',
            'Participación',
            'Cobertura',
            'Brecha (vs Depto)'
        ]],
        body: bodyTable,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2, textColor: [51, 65, 85], lineColor: [226, 232, 240], lineWidth: 0.2, valign: 'middle' },
        headStyles: { fillColor: colorPrimario, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9, halign: 'center' },
        columnStyles: {
            0: { cellWidth: 70 },
            1: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
            2: { cellWidth: 30, halign: 'center' },
            3: { cellWidth: 25, halign: 'center' },
            4: { cellWidth: 25, halign: 'center' },
            5: { cellWidth: 25, halign: 'center' },
            6: { cellWidth: 'auto', halign: 'center' },
        },
        margin: { left: margin, right: margin },
        didParseCell: (data) => {
            if (data.section === 'body') {
                const rowData = itemsOrdenados[data.row.index];
                if (data.column.index === 1 || data.column.index === 2) {
                    const meta = getNivelMeta(rowData.ire);
                    data.cell.styles.textColor = hexToRgb(meta.color);
                    if (data.column.index === 1) data.cell.styles.fontStyle = 'bold';
                }
            }
        }
    });

    y = doc.lastAutoTable.finalY + 8;

    // ============================================================
    // LEYENDA
    // ============================================================
    if (y > pageHeight - 30) {
        doc.addPage();
        y = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('LEYENDA DE NIVELES DE RIESGO', margin, y);
    y += 4;

    const leyenda = [
        { label: 'Estable (0-20)', color: '#10b981' },
        { label: 'En observación (21-45)', color: '#f59e0b' },
        { label: 'En riesgo (46-70)', color: '#f97316' },
        { label: 'Crítico (71-100)', color: '#ef4444' }
    ];

    leyenda.forEach((l) => {
        const rgb = hexToRgb(l.color);
        doc.setFillColor(...rgb);
        doc.rect(margin, y - 2.5, 3, 3, 'F');
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(l.label, margin + 5, y);
        y += 5;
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
        doc.text('SSAM · Reporte generado automáticamente', margin, pageHeight - 10);
        doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 10, { align: 'right' });
    }

    const nombreArchivo = `IRE_${nivel === 'distrito' ? 'Distritos' : 'UE'}_${data.departamento.replace(/\s+/g, '_')}_Gestion_${data.gestion}_${new Date().getTime()}.pdf`;
    doc.save(nombreArchivo);
};

// ============================================================
// EXPORTAR A CSV (MISMAS COLUMNAS QUE PDF, NIVEL AL FINAL)
// ============================================================
export const exportarCsvIRE = ({ data, nivel }) => {
    const itemsOrdenados = [...data.items].sort((a, b) => {
        if (a.ire === null && b.ire === null) return 0;
        if (a.ire === null) return 1;
        if (b.ire === null) return -1;
        return b.ire - a.ire;
    });

    // Cabeceras exactas del PDF, pero con Nivel al final
    const headers = [
        nivel === 'distrito' ? 'Distrito' : 'Unidad Educativa',
        'IRE',
        'Rendimiento',
        'Participación',
        'Cobertura',
        'Brecha',
        'Nivel'
    ];

    // Filas con datos o '—' si faltan
    const rows = itemsOrdenados.map(item => [
        item.nombre || '—',
        item.ire !== null ? item.ire : '—',
        item.metricas.promedio !== null ? item.metricas.promedio : '—',
        item.metricas.pct_participacion !== null ? item.metricas.pct_participacion : '—',
        item.desglose.cobertura.detalle?.pct_avance !== undefined ? item.desglose.cobertura.detalle.pct_avance : '—',
        item.desglose.brecha.valor !== null ? item.desglose.brecha.valor : '—',
        item.nivel || 'Sin datos'
    ]);

    // Construir contenido CSV
    const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => {
            const cellStr = String(cell);
            if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
                return `"${cellStr.replace(/"/g, '""')}"`;
            }
            return cellStr;
        }).join(','))
    ].join('\n');

    // Añadir BOM para Excel
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    const nombreArchivo = `IRE_${nivel === 'distrito' ? 'Distritos' : 'UE'}_${data.departamento.replace(/\s+/g, '_')}_Gestion_${data.gestion}_${new Date().getTime()}.csv`;
    link.setAttribute('download', nombreArchivo);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};