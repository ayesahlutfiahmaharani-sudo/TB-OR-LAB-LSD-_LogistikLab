import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

const PALETTE = {
  ink: '#111827',
  muted: '#4B5563',
  surface: '#FFFFFF',
  headerBg: '#F3F4F6',
  borderOuter: '#9CA3AF',
  borderCell: '#D1D5DB',
  lineDark: '#111827',
  dangerText: '#991B1B',
};

const PAGE = {
  marginX: 40,
  top: 40,
  bottomLimit: 778, // A4 height 841.89 - ruang footer
  contentWidth: 515.28,
};

const BULAN_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SUMBER_LABELS = {
  batch_baru: 'Batch Baru',
  penyerahan: 'Penyerahan Praktikum',
  pengembalian: 'Pengembalian',
  penyesuaian: 'Penyesuaian Stok',
};

function filename(report, format) {
  const academicYear = report.periode.tahun_ajaran.replaceAll('/', '-');
  return `laporan-mutasi-${academicYear}-${report.periode.semester}.${format}`;
}

function formatQty(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('id-ID');
  return num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function formatDateID(isoDate) {
  if (!isoDate) return '-';
  const datePart = String(isoDate).slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return String(isoDate);
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatDateTimeID(isoTimestamp) {
  if (!isoTimestamp) return '-';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return String(isoTimestamp);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t) => (parts.find((p) => p.type === t) || {}).value || '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

function formatTanggalPanjangID(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(d);
  const get = (t) => Number((parts.find((p) => p.type === t) || {}).value || 0);
  return `${get('day')} ${BULAN_ID[get('month') - 1] || ''} ${get('year')}`.trim();
}

function formatSemesterLabel(periode) {
  if (!periode) return '-';
  const sem = String(periode.semester || '');
  const semCap = sem ? sem[0].toUpperCase() + sem.slice(1).toLowerCase() : '-';
  return `${semCap} ${periode.tahun_ajaran || ''}`.trim();
}

function formatMutationReason(m) {
  if (m.sumber === 'penyesuaian') {
    return m.alasan ? `Alasan: ${m.alasan}` : 'Penyesuaian stok manual oleh petugas';
  }
  if (m.sumber === 'penyerahan') {
    return m.mata_praktikum
      ? `Praktikum ${m.mata_praktikum}`
      : 'Penggunaan bahan untuk kegiatan praktikum';
  }
  if (m.sumber === 'pengembalian') {
    return m.mata_praktikum
      ? `Sisa praktikum ${m.mata_praktikum}`
      : 'Pengembalian sisa bahan setelah praktikum';
  }
  if (m.sumber === 'batch_baru') {
    return 'Penambahan stok dari penerimaan batch baru';
  }
  return '-';
}

function drawFormalLetterhead(doc, { title, subtitle, leftMeta = [], rightMeta = [] }) {
  const y = PAGE.top - 4;

  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor(PALETTE.ink)
    .text('LABORATORIUM KIMIA TERPADU', PAGE.marginX, y, {
      width: PAGE.contentWidth,
      align: 'center',
    });

  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(PALETTE.muted)
    .text('Sistem Logistik Alat dan Bahan Habis Pakai (LogistikLab)', PAGE.marginX, y + 15, {
      width: PAGE.contentWidth,
      align: 'center',
    });

  const line1Y = y + 30;
  doc
    .moveTo(PAGE.marginX, line1Y)
    .lineTo(PAGE.marginX + PAGE.contentWidth, line1Y)
    .lineWidth(1.5)
    .strokeColor(PALETTE.lineDark)
    .stroke();

  doc
    .moveTo(PAGE.marginX, line1Y + 2.5)
    .lineTo(PAGE.marginX + PAGE.contentWidth, line1Y + 2.5)
    .lineWidth(0.5)
    .strokeColor(PALETTE.muted)
    .stroke();

  let curY = line1Y + 13;
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(PALETTE.ink)
    .text(title, PAGE.marginX, curY, {
      width: PAGE.contentWidth,
      align: 'center',
    });
  curY = doc.y + 2;

  if (subtitle) {
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(PALETTE.muted)
      .text(subtitle, PAGE.marginX, curY, {
        width: PAGE.contentWidth,
        align: 'center',
      });
    curY = doc.y + 12;
  } else {
    curY += 10;
  }

  const rowCount = Math.max(leftMeta.length, rightMeta.length);
  if (rowCount > 0) {
    const colGap = 16;
    const colW = (PAGE.contentWidth - colGap) / 2;
    const labelW = 92;

    for (let i = 0; i < rowCount; i += 1) {
      const lItem = leftMeta[i];
      const rItem = rightMeta[i];
      let rowH = 13;

      if (lItem) {
        const xL = PAGE.marginX;
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(PALETTE.muted)
          .text(lItem.label, xL, curY, { width: labelW - 6, lineBreak: false });
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(PALETTE.ink)
          .text(':', xL + labelW - 6, curY, { width: 8, lineBreak: false });
        const valW = colW - labelW - 2;
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(PALETTE.ink)
          .text(String(lItem.value || '-'), xL + labelW + 2, curY, { width: valW });
        rowH = Math.max(rowH, doc.y - curY + 2);
      }

      if (rItem) {
        const xR = PAGE.marginX + colW + colGap;
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(PALETTE.muted)
          .text(rItem.label, xR, curY, { width: labelW - 6, lineBreak: false });
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(PALETTE.ink)
          .text(':', xR + labelW - 6, curY, { width: 8, lineBreak: false });
        const valW = colW - labelW - 2;
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(PALETTE.ink)
          .text(String(rItem.value || '-'), xR + labelW + 2, curY, { width: valW });
        rowH = Math.max(rowH, doc.y - curY + 2);
      }

      curY += rowH;
    }

    curY += 6;
    doc
      .moveTo(PAGE.marginX, curY)
      .lineTo(PAGE.marginX + PAGE.contentWidth, curY)
      .lineWidth(0.5)
      .strokeColor(PALETTE.borderCell)
      .stroke();
    curY += 12;
  }

  return curY;
}

function drawSectionHeading(doc, y, text) {
  if (y + 34 > PAGE.bottomLimit) {
    doc.addPage();
    y = PAGE.top;
  }

  doc
    .font('Helvetica-Bold')
    .fontSize(9.5)
    .fillColor(PALETTE.ink)
    .text(text, PAGE.marginX, y, { width: PAGE.contentWidth });

  return doc.y + 5;
}

function measureCellHeight(doc, cell, colWidth) {
  const innerW = Math.max(10, colWidth - 10);
  const primaryText =
    cell && typeof cell === 'object' ? String(cell.text ?? '-') : String(cell ?? '-');
  const subText = cell && typeof cell === 'object' && cell.sub ? String(cell.sub) : '';

  doc.font('Helvetica').fontSize(7.8);
  const primaryH = doc.heightOfString(primaryText, { width: innerW });

  let subH = 0;
  if (subText) {
    doc.font('Helvetica').fontSize(6.8);
    subH = doc.heightOfString(subText, { width: innerW }) + 1.5;
  }

  return primaryH + subH;
}

function drawTableHeaderRow(doc, y, columns) {
  const headerH = 21;
  doc.save();
  doc
    .rect(PAGE.marginX, y, PAGE.contentWidth, headerH)
    .fillAndStroke(PALETTE.headerBg, PALETTE.borderOuter);
  doc.restore();

  let curX = PAGE.marginX;
  columns.forEach((col, idx) => {
    if (idx > 0) {
      doc
        .moveTo(curX, y)
        .lineTo(curX, y + headerH)
        .lineWidth(0.5)
        .strokeColor(PALETTE.borderOuter)
        .stroke();
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(7.3)
      .fillColor(PALETTE.ink)
      .text(String(col.header || ''), curX + 5, y + 6.5, {
        width: col.width - 10,
        align: col.align || 'left',
        lineBreak: false,
      });
    curX += col.width;
  });

  return y + headerH;
}

function drawTable(doc, startY, { columns, rows, emptyText = 'Tidak ada data.' }) {
  let y = startY;

  if (y + 44 > PAGE.bottomLimit) {
    doc.addPage();
    y = PAGE.top;
  }

  y = drawTableHeaderRow(doc, y, columns);

  if (!rows || rows.length === 0) {
    const emptyH = 26;
    doc.save();
    doc
      .rect(PAGE.marginX, y, PAGE.contentWidth, emptyH)
      .fillAndStroke(PALETTE.surface, PALETTE.borderCell);
    doc.restore();
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(PALETTE.muted)
      .text(emptyText, PAGE.marginX + 10, y + 8, {
        width: PAGE.contentWidth - 20,
        align: 'center',
      });
    return y + emptyH + 8;
  }

  const padY = 5;

  rows.forEach((row) => {
    let maxTextH = 10;
    columns.forEach((col, colIdx) => {
      const h = measureCellHeight(doc, row[colIdx], col.width);
      if (h > maxTextH) maxTextH = h;
    });
    const rowH = Math.max(19, Math.ceil(maxTextH + padY * 2));

    if (y + rowH > PAGE.bottomLimit) {
      doc.addPage();
      y = PAGE.top;
      y = drawTableHeaderRow(doc, y, columns);
    }

    doc.save();
    doc.rect(PAGE.marginX, y, PAGE.contentWidth, rowH).fill(PALETTE.surface);
    doc
      .rect(PAGE.marginX, y, PAGE.contentWidth, rowH)
      .lineWidth(0.5)
      .strokeColor(PALETTE.borderCell)
      .stroke();
    doc.restore();

    let curX = PAGE.marginX;
    columns.forEach((col, colIdx) => {
      if (colIdx > 0) {
        doc
          .moveTo(curX, y)
          .lineTo(curX, y + rowH)
          .lineWidth(0.45)
          .strokeColor(PALETTE.borderCell)
          .stroke();
      }

      const cell = row[colIdx];
      const isObj = cell && typeof cell === 'object';
      const primaryText = isObj ? String(cell.text ?? '-') : String(cell ?? '-');
      const subText = isObj && cell.sub ? String(cell.sub) : '';
      const bold = isObj ? Boolean(cell.bold) : Boolean(col.bold);
      const color = (isObj && cell.color) || col.color || PALETTE.ink;
      const subColor = (isObj && cell.subColor) || PALETTE.muted;
      const align = (isObj && cell.align) || col.align || 'left';
      const innerW = Math.max(10, col.width - 10);

      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(7.8)
        .fillColor(color)
        .text(primaryText, curX + 5, y + padY, {
          width: innerW,
          align,
        });

      if (subText) {
        const pH = doc.heightOfString(primaryText, { width: innerW });
        doc
          .font('Helvetica')
          .fontSize(6.7)
          .fillColor(subColor)
          .text(subText, curX + 5, y + padY + pH + 1.5, {
            width: innerW,
            align,
          });
      }

      curX += col.width;
    });

    y += rowH;
  });

  return y + 8;
}

function finalizeDocument(doc, { footerTitle, signerName, longDate }) {
  let signY = doc.y + 8;
  if (signY + 72 > PAGE.bottomLimit) {
    doc.addPage();
    signY = PAGE.top + 8;
  }

  const signW = 185;
  const signX = PAGE.marginX + PAGE.contentWidth - signW;

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(PALETTE.ink)
    .text(`Lab Kimia Terpadu, ${longDate}`, signX, signY, {
      width: signW,
      align: 'left',
    });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(PALETTE.ink)
    .text('Kepala Laboratorium,', signX, signY + 11, {
      width: signW,
      align: 'left',
    });

  const lineY = signY + 48;
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor(PALETTE.ink)
    .text(signerName || 'Kepala Laboratorium', signX, lineY, {
      width: signW,
      align: 'left',
    });
  doc
    .moveTo(signX, lineY + 12)
    .lineTo(signX + signW - 15, lineY + 12)
    .lineWidth(0.5)
    .strokeColor(PALETTE.muted)
    .stroke();

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    const footerLineY = doc.page.height - 36;
    doc
      .moveTo(PAGE.marginX, footerLineY)
      .lineTo(PAGE.marginX + PAGE.contentWidth, footerLineY)
      .lineWidth(0.5)
      .strokeColor(PALETTE.borderCell)
      .stroke();

    doc
      .font('Helvetica')
      .fontSize(7.3)
      .fillColor(PALETTE.muted)
      .text(footerTitle || 'LogistikLab — Laboratorium Kimia Terpadu', PAGE.marginX, footerLineY + 7, {
        width: 350,
        lineBreak: false,
      });

    doc
      .font('Helvetica')
      .fontSize(7.3)
      .fillColor(PALETTE.muted)
      .text(`Halaman ${i + 1} dari ${range.count}`, PAGE.marginX + 350, footerLineY + 7, {
        width: PAGE.contentWidth - 350,
        align: 'right',
        lineBreak: false,
      });

    doc.page.margins.bottom = prevBottom;
  }
}

function renderPdfToBuffer(buildFn) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: PAGE.marginX,
      bufferPages: true,
      info: {
        Title: 'Laporan LogistikLab — Laboratorium Kimia Terpadu',
        Author: 'LogistikLab',
        Creator: 'LogistikLab Backend API',
      },
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      buildFn(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function formatRincianMasukSub(rincian) {
  if (!rincian) return '';
  const parts = [];
  if (Number(rincian.batch_baru || 0) > 0) parts.push(`Batch: ${formatQty(rincian.batch_baru)}`);
  if (Number(rincian.pengembalian || 0) > 0) parts.push(`Kembali: ${formatQty(rincian.pengembalian)}`);
  if (Number(rincian.penyesuaian || 0) > 0) parts.push(`Sesuai: ${formatQty(rincian.penyesuaian)}`);
  return parts.join(', ');
}

function formatRincianKeluarSub(rincian) {
  if (!rincian) return '';
  const parts = [];
  if (Number(rincian.penyerahan || 0) > 0) parts.push(`Prak: ${formatQty(rincian.penyerahan)}`);
  if (Number(rincian.penyesuaian || 0) > 0) parts.push(`Sesuai: ${formatQty(rincian.penyesuaian)}`);
  return parts.join(', ');
}

function buildMutationTableRows(mutations = []) {
  return mutations.map((m) => {
    const pihakUtama = (m.pengguna && m.pengguna.nama) || 'Sistem';
    const subPihak = m.pengaju && m.pengaju.nama
      ? `Peminta: ${m.pengaju.nama}`
      : (m.pengguna && m.pengguna.username ? m.pengguna.username : '');

    return {
      0: { text: formatDateTimeID(m.waktu_mutasi), color: PALETTE.muted },
      1: { text: m.nama_bahan || '-', bold: true, sub: `Batch: ${m.kode_batch || `#${m.id_batch}`}` },
      2: {
        text: m.jenis_mutasi === 'masuk' ? 'Masuk' : 'Keluar',
        bold: m.jenis_mutasi === 'keluar',
      },
      3: {
        text: SUMBER_LABELS[m.sumber] || m.sumber || '-',
        bold: true,
        sub: formatMutationReason(m),
        subColor: m.alasan ? PALETTE.ink : PALETTE.muted,
      },
      4: {
        text: `${m.jenis_mutasi === 'masuk' ? '+' : '-'}${formatQty(m.jumlah)}`,
        bold: true,
        sub: m.satuan || '',
      },
      5: {
        text: pihakUtama,
        sub: subPihak,
      },
    };
  });
}

export async function exportLaporanXlsx(report) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Laporan Mutasi');

  sheet.addRow(['Laporan Mutasi Semester']);
  sheet.addRow(['Tahun Ajaran', report.periode.tahun_ajaran]);
  sheet.addRow(['Semester', report.periode.semester]);
  sheet.addRow(['Tanggal Mulai', report.periode.tanggal_mulai]);
  sheet.addRow(['Tanggal Selesai', report.periode.tanggal_selesai]);
  sheet.addRow([]);
  sheet.addRow([
    'ID Bahan',
    'Nama Bahan',
    'Satuan',
    'Stok Awal',
    'Total Masuk',
    'Total Keluar',
    'Stok Akhir',
    'Masuk Batch Baru',
    'Masuk Pengembalian',
    'Masuk Penyesuaian',
    'Keluar Penyerahan',
    'Keluar Penyesuaian',
  ]);

  for (const item of report.item) {
    sheet.addRow([
      item.id_bahan,
      item.nama_bahan,
      item.satuan,
      item.stok_awal,
      item.total_masuk,
      item.total_keluar,
      item.stok_akhir,
      item.rincian_masuk.batch_baru,
      item.rincian_masuk.pengembalian,
      item.rincian_masuk.penyesuaian,
      item.rincian_keluar.penyerahan,
      item.rincian_keluar.penyesuaian,
    ]);
  }

  sheet.columns.forEach((column) => {
    column.width = 18;
  });
  sheet.getRow(6).font = { bold: true };

  return {
    buffer: await workbook.xlsx.writeBuffer(),
    filename: filename(report, 'xlsx'),
  };
}

export async function exportLaporanPdf(report, context = {}) {
  const mutations = Array.isArray(context.mutations) ? context.mutations : [];
  const lowStockItems = Array.isArray(context.lowStockItems) ? context.lowStockItems : [];
  const expiryWarnings = context.expiryWarnings || { sudah_kedaluwarsa: [], mendekati: [] };
  const expiryAlertBatches = [
    ...(expiryWarnings.sudah_kedaluwarsa || []).map((b) => ({ ...b, statusLabel: 'Kedaluwarsa', isExpired: true })),
    ...(expiryWarnings.mendekati || []).map((b) => ({ ...b, statusLabel: 'Mendekati kedaluwarsa', isExpired: false })),
  ];
  const user = context.user || {};

  const now = new Date();
  const printedDateTime = formatDateTimeID(now.toISOString());
  const longDate = formatTanggalPanjangID(now);
  const semesterLabel = formatSemesterLabel(report.periode);
  const rangeStr = report.periode
    ? `${formatDateID(report.periode.tanggal_mulai)} s.d. ${formatDateID(report.periode.tanggal_selesai)}`
    : '-';

  const masukTrx = mutations.filter((m) => m.jenis_mutasi === 'masuk').length;
  const keluarTrx = mutations.filter((m) => m.jenis_mutasi === 'keluar').length;

  const buffer = await renderPdfToBuffer((doc) => {
    let y = drawFormalLetterhead(doc, {
      title: 'LAPORAN MUTASI BAHAN DAN ALAT LABORATORIUM',
      subtitle: `Semester ${semesterLabel}`,
      leftMeta: [
        { label: 'Periode Semester', value: rangeStr },
        { label: 'Penanggung Jawab', value: `${user.nama || 'Kepala Laboratorium'} (Kepala Lab)` },
      ],
      rightMeta: [
        { label: 'Tanggal Cetak', value: `${longDate}, ${printedDateTime.slice(11)} WIB` },
        {
          label: 'Ringkasan Data',
          value: `${report.item.length} bahan, ${mutations.length} transaksi (${masukTrx} masuk, ${keluarTrx} keluar)`,
        },
      ],
    });

    y = drawSectionHeading(doc, y, 'A. Rekapitulasi Mutasi Stok per Bahan');

    const rekapColumns = [
      { header: 'No', width: 24, align: 'center' },
      { header: 'Nama Bahan / Alat', width: 131.28, align: 'left', bold: true },
      { header: 'Satuan', width: 46, align: 'left' },
      { header: 'Stok Awal', width: 54, align: 'right' },
      { header: 'Masuk', width: 100, align: 'right' },
      { header: 'Keluar', width: 100, align: 'right' },
      { header: 'Stok Akhir', width: 60, align: 'right', bold: true },
    ];

    const rekapRows = (report.item || []).map((it, idx) => ({
      0: { text: String(idx + 1), color: PALETTE.muted },
      1: { text: it.nama_bahan },
      2: { text: it.satuan, color: PALETTE.muted },
      3: { text: formatQty(it.stok_awal) },
      4: {
        text: `+${formatQty(it.total_masuk)}`,
        bold: Number(it.total_masuk) > 0,
        color: Number(it.total_masuk) > 0 ? PALETTE.ink : PALETTE.muted,
        sub: formatRincianMasukSub(it.rincian_masuk),
      },
      5: {
        text: `-${formatQty(it.total_keluar)}`,
        bold: Number(it.total_keluar) > 0,
        color: Number(it.total_keluar) > 0 ? PALETTE.ink : PALETTE.muted,
        sub: formatRincianKeluarSub(it.rincian_keluar),
      },
      6: { text: formatQty(it.stok_akhir), bold: true },
    }));

    y = drawTable(doc, y, {
      columns: rekapColumns,
      rows: rekapRows,
      emptyText: 'Belum ada data rekapitulasi mutasi untuk semester ini.',
    });

    doc
      .font('Helvetica-Oblique')
      .fontSize(7)
      .fillColor(PALETTE.muted)
      .text(
        'Catatan: Rincian masuk (Batch = Batch Baru, Kembali = Pengembalian, Sesuai = Penyesuaian); rincian keluar (Prak = Penyerahan Praktikum, Sesuai = Penyesuaian).',
        PAGE.marginX,
        y - 2,
        { width: PAGE.contentWidth },
      );
    y = doc.y + 10;

    y = drawSectionHeading(doc, y, 'B. Rincian Riwayat Penambahan dan Pengurangan Stok');

    const mutasiColumns = [
      { header: 'Tanggal & Waktu', width: 76, align: 'left' },
      { header: 'Bahan & Batch', width: 118.28, align: 'left' },
      { header: 'Jenis', width: 44, align: 'center' },
      { header: 'Sumber & Alasan', width: 141, align: 'left' },
      { header: 'Jumlah', width: 58, align: 'right' },
      { header: 'Pihak Terlibat', width: 78, align: 'left' },
    ];

    y = drawTable(doc, y, {
      columns: mutasiColumns,
      rows: buildMutationTableRows(mutations),
      emptyText: 'Tidak ada transaksi mutasi tercatat pada rentang semester ini.',
    });

    if (lowStockItems.length > 0 || expiryAlertBatches.length > 0) {
      y = drawSectionHeading(doc, y + 4, 'C. Peringatan Stok Menipis dan Kedaluwarsa Saat Ini');

      if (lowStockItems.length > 0) {
        const lowColumns = [
          { header: 'Bahan (Stok Menipis)', width: 215.28, align: 'left', bold: true },
          { header: 'Stok Saat Ini', width: 85, align: 'right' },
          { header: 'Batas Minimum', width: 85, align: 'right' },
          { header: 'Satuan', width: 60, align: 'left' },
          { header: 'Status', width: 70, align: 'center' },
        ];
        const lowRows = lowStockItems.map((it) => ({
          0: { text: it.nama_bahan },
          1: { text: formatQty(it.stok_tersedia), color: PALETTE.dangerText, bold: true },
          2: { text: formatQty(it.batas_minimum) },
          3: { text: it.satuan || '-', color: PALETTE.muted },
          4: { text: 'Menipis', color: PALETTE.dangerText, bold: true },
        }));
        y = drawTable(doc, y, { columns: lowColumns, rows: lowRows });
      }

      if (expiryAlertBatches.length > 0) {
        const edColumns = [
          { header: 'Kode Batch', width: 98, align: 'left', bold: true },
          { header: 'Nama Bahan', width: 135.28, align: 'left' },
          { header: 'Tgl Masuk', width: 65, align: 'left' },
          { header: 'Kedaluwarsa', width: 75, align: 'left' },
          { header: 'Stok Sisa', width: 65, align: 'right' },
          { header: 'Status', width: 77, align: 'center' },
        ];
        const edRows = expiryAlertBatches.map((bt) => ({
          0: { text: bt.kode_batch },
          1: { text: bt.nama_bahan, bold: true },
          2: { text: formatDateID(bt.tanggal_masuk), color: PALETTE.muted },
          3: {
            text: formatDateID(bt.tanggal_kedaluwarsa),
            color: bt.isExpired ? PALETTE.dangerText : PALETTE.ink,
            bold: true,
          },
          4: { text: formatQty(bt.stok_sisa), sub: bt.satuan || '' },
          5: {
            text: bt.statusLabel,
            bold: true,
            color: bt.isExpired ? PALETTE.dangerText : PALETTE.ink,
          },
        }));
        y = drawTable(doc, y, { columns: edColumns, rows: edRows });
      }
    }

    doc.y = y;
    finalizeDocument(doc, {
      footerTitle: `LogistikLab — Laporan Mutasi Semester (${semesterLabel})`,
      signerName: user.nama || 'Kepala Laboratorium',
      longDate,
    });
  });

  return {
    buffer,
    filename: filename(report, 'pdf'),
  };
}

export async function exportMutasiHistoryPdf({
  mutations = [],
  adjustments = [],
  filtersSummary = {},
  user = {},
}) {
  const now = new Date();
  const printedDateTime = formatDateTimeID(now.toISOString());
  const longDate = formatTanggalPanjangID(now);
  const masukCount = mutations.filter((m) => m.jenis_mutasi === 'masuk').length;
  const keluarCount = mutations.filter((m) => m.jenis_mutasi === 'keluar').length;

  const buffer = await renderPdfToBuffer((doc) => {
    let y = drawFormalLetterhead(doc, {
      title: 'LAPORAN RIWAYAT MUTASI DAN PENYESUAIAN STOK',
      subtitle: `Periode: ${filtersSummary.periode || 'Semua Tanggal'}`,
      leftMeta: [
        { label: 'Filter Bahan', value: filtersSummary.bahan || 'Semua Bahan' },
        { label: 'Jenis & Sumber', value: filtersSummary.jenisSumber || 'Semua Jenis & Sumber' },
        { label: 'Penanggung Jawab', value: `${user.nama || 'Kepala Laboratorium'} (Kepala Lab)` },
      ],
      rightMeta: [
        { label: 'Tanggal Cetak', value: `${longDate}, ${printedDateTime.slice(11)} WIB` },
        { label: 'Total Mutasi', value: `${mutations.length} transaksi (${masukCount} masuk, ${keluarCount} keluar)` },
        { label: 'Penyesuaian Stok', value: `${adjustments.length} catatan penyesuaian` },
      ],
    });

    y = drawSectionHeading(doc, y, 'A. Rincian Riwayat Mutasi Penambahan dan Pengurangan Stok');

    const mutasiColumns = [
      { header: 'Tanggal & Waktu', width: 76, align: 'left' },
      { header: 'Bahan & Batch', width: 118.28, align: 'left' },
      { header: 'Jenis', width: 44, align: 'center' },
      { header: 'Sumber & Alasan', width: 141, align: 'left' },
      { header: 'Jumlah', width: 58, align: 'right' },
      { header: 'Pihak Terlibat', width: 78, align: 'left' },
    ];

    y = drawTable(doc, y, {
      columns: mutasiColumns,
      rows: buildMutationTableRows(mutations),
      emptyText: 'Tidak ada data mutasi yang cocok dengan filter yang dipilih.',
    });

    if (adjustments.length > 0) {
      y = drawSectionHeading(doc, y + 4, 'B. Catatan Penyesuaian Stok (Rusak, Kedaluwarsa & Koreksi)');

      const adjColumns = [
        { header: 'Tanggal & Waktu', width: 76, align: 'left' },
        { header: 'Kode Batch', width: 120.28, align: 'left' },
        { header: 'Arah', width: 68, align: 'center' },
        { header: 'Jumlah', width: 56, align: 'right' },
        { header: 'Alasan Penyesuaian', width: 120, align: 'left' },
        { header: 'Petugas', width: 75, align: 'left' },
      ];

      const adjRows = adjustments.map((a) => {
        const isMasuk = a.jenis === 'masuk' || a.jenis === 'tambah';
        return {
          0: { text: formatDateTimeID(a.waktu_kelola), color: PALETTE.muted },
          1: { text: a.kode_batch || `#${a.id_batch}`, bold: true },
          2: { text: isMasuk ? 'Penambahan' : 'Pengurangan', bold: !isMasuk },
          3: {
            text: `${isMasuk ? '+' : '-'}${formatQty(a.jumlah)}`,
            bold: true,
            sub: `Sisa: ${formatQty(a.stok_sisa_baru)}`,
          },
          4: { text: a.alasan || '-' },
          5: {
            text: (a.pengguna && a.pengguna.nama) || 'Sistem',
            sub: (a.pengguna && a.pengguna.username) || '',
          },
        };
      });

      y = drawTable(doc, y, {
        columns: adjColumns,
        rows: adjRows,
      });
    }

    doc.y = y;
    finalizeDocument(doc, {
      footerTitle: 'LogistikLab — Laporan Riwayat Mutasi & Penyesuaian Stok',
      signerName: user.nama || 'Kepala Laboratorium',
      longDate,
    });
  });

  return {
    buffer,
    filename: 'riwayat-mutasi-logistiklab.pdf',
  };
}
