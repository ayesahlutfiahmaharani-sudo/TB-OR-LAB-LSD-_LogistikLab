import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

function filename(report, format) {
  const academicYear = report.periode.tahun_ajaran.replaceAll('/', '-');
  return `laporan-mutasi-${academicYear}-${report.periode.semester}.${format}`;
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

export async function exportLaporanPdf(report) {
  const chunks = [];
  const document = new PDFDocument({ margin: 40 });

  document.on('data', (chunk) => chunks.push(chunk));
  const completion = new Promise((resolve, reject) => {
    document.on('end', resolve);
    document.on('error', reject);
  });

  document.fontSize(16).text('Laporan Mutasi Semester', { align: 'center' });
  document.moveDown();
  document.fontSize(10);
  document.text(`Tahun Ajaran: ${report.periode.tahun_ajaran}`);
  document.text(`Semester: ${report.periode.semester}`);
  document.text(`Periode: ${report.periode.tanggal_mulai} s.d. ${report.periode.tanggal_selesai}`);
  document.moveDown();

  for (const item of report.item) {
    document
      .fontSize(11)
      .text(`${item.id_bahan}. ${item.nama_bahan} (${item.satuan})`);
    document
      .fontSize(9)
      .text(
        `Stok awal: ${item.stok_awal} | Masuk: ${item.total_masuk} | Keluar: ${item.total_keluar} | Stok akhir: ${item.stok_akhir}`,
      );
  }

  document.end();
  await completion;

  return {
    buffer: Buffer.concat(chunks),
    filename: filename(report, 'pdf'),
  };
}
