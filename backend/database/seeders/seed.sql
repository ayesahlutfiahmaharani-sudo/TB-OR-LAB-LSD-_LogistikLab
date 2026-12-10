-- =====================================================
-- LogistikLab - Sample Data (Laboratorium Kimia)
-- Jalankan setelah schema.sql
-- =====================================================

USE logistiklab;

-- -----------------------------------------------------
-- pengguna
-- Password sampel semua pengguna: "password123" (hash bcrypt, cost 10).
-- -----------------------------------------------------
INSERT INTO pengguna (id_pengguna, nama, username, password, peran) VALUES
(1, 'Dr. Rina Kartika, M.Si.', 'rina.kartika',  '$2b$10$mQVtB2ZSlaXx.px2BzoDoel/ySEuDoRCxOUR2dbl/eOTpum.WbZUy', 'dosen_asisten'),
(2, 'Budi Santoso',            'budi.santoso',  '$2b$10$mQVtB2ZSlaXx.px2BzoDoel/ySEuDoRCxOUR2dbl/eOTpum.WbZUy', 'dosen_asisten'),
(3, 'Hendra Wijaya, S.Si.',    'hendra.wijaya', '$2b$10$mQVtB2ZSlaXx.px2BzoDoel/ySEuDoRCxOUR2dbl/eOTpum.WbZUy', 'laboran'),
(4, 'Prof. Andi Pratama',      'andi.pratama',  '$2b$10$mQVtB2ZSlaXx.px2BzoDoel/ySEuDoRCxOUR2dbl/eOTpum.WbZUy', 'kepala_lab');

-- -----------------------------------------------------
-- bahan (kategori: Bahan / Alat)
-- -----------------------------------------------------
INSERT INTO bahan (id_bahan, nama_bahan, kategori, satuan, batas_minimum, status_aktif, lokasi_simpan) VALUES
(1, 'Etanol 96%',                  'Bahan',  'liter', 2.00,   TRUE,  'Lemari Asam A'),
(2, 'Asam Klorida (HCl) 37%',      'Bahan',  'liter', 1.00,   TRUE,  'Lemari Asam B'),
(3, 'Natrium Hidroksida (NaOH)',   'Bahan',  'gram',  500.00, TRUE,  'Rak Basa'),
(4, 'Akuades',                     'Bahan',  'liter', 20.00,  TRUE,  'Rak Pelarut'),
(5, 'Indikator Fenolftalein (PP)', 'Bahan',  'botol', 2.00,   TRUE,  'Lemari Indikator'),
(6, 'Kertas Saring Whatman No. 42','Alat',   'lembar',100.00, TRUE,  'Laci Alat 1'),
(7, 'Sarung Tangan Nitril',        'Alat',   'pasang',20.00,  TRUE,  'Rak APD'),
(8, 'Kertas pH Universal',         'Bahan',  'box',   2.00,   TRUE,  'Lemari Indikator'),
(9, 'Kloroform',                   'Bahan',  'liter', 1.00,   FALSE, 'Lemari Asam A');

-- -----------------------------------------------------
-- pengajuan
-- -----------------------------------------------------
INSERT INTO pengajuan (id_pengajuan, id_pengaju, id_verifikator, mata_praktikum, tanggal_praktikum, tanggal_pengajuan, status, keterangan) VALUES
(1, 1, 3,    'Kimia Dasar',     '2026-10-14', '2026-10-07', 'diserahkan', 'Kertas pH disetujui sebagian (stok terbatas)'),
(2, 2, 3,    'Kimia Analitik',  '2026-11-18', '2026-11-11', 'diserahkan', 'Jumlah NaOH disetujui sebagian'),
(3, 1, NULL, 'Kimia Organik',   '2026-12-16', '2026-12-08', 'diajukan',   NULL),
(4, 2, 3,    'Biokimia',        '2026-12-02', '2026-11-26', 'ditolak',    'Kloroform tidak tersedia karena sudah kedaluwarsa dan dimusnahkan');

-- -----------------------------------------------------
-- detail_pengajuan
-- -----------------------------------------------------
INSERT INTO detail_pengajuan (id_detail_pengajuan, id_pengajuan, id_bahan, jumlah_diminta, jumlah_disetujui) VALUES
-- Pengajuan 1 (Kimia Dasar)
(1,  1, 1, 2.00,   2.00),
(2,  1, 2, 1.00,   1.00),
(3,  1, 3, 200.00, 200.00),
(4,  1, 5, 2.00,   2.00),
(5,  1, 7, 30.00,  30.00),
(6,  1, 8, 3.00,   2.00),
-- Pengajuan 2 (Kimia Analitik)
(7,  2, 3, 300.00, 250.00),
(8,  2, 4, 20.00,  20.00),
(9,  2, 6, 100.00, 100.00),
(10, 2, 5, 1.00,   1.00),
-- Pengajuan 3 (Kimia Organik) - menunggu verifikasi
(11, 3, 1, 3.00,   NULL),
(12, 3, 2, 1.00,   NULL),
(13, 3, 7, 20.00,  NULL),
-- Pengajuan 4 (Biokimia) - ditolak
(14, 4, 9, 1.00,   0.00);

-- -----------------------------------------------------
-- batch_bahan
-- Tiap batch punya tanggal kedaluwarsa sendiri (NULL jika tidak ada).
-- Batch 6 & 10 sudah kedaluwarsa dan stoknya sudah dikurangi.
-- Batch 3 (HCl) akan kedaluwarsa 2026-12-31.
-- -----------------------------------------------------
INSERT INTO batch_bahan (id_batch, kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa) VALUES
(1,  'ETN-20260610-01', 1, 3, 10.00,   8.50,    '2026-06-10', '2027-06-10'),  -- Etanol
(2,  'ETN-20261005-01', 1, 3, 10.00,   10.00,   '2026-10-05', '2028-10-05'),  -- Etanol (batch baru)
(3,  'HCL-20260301-01', 2, 3, 5.00,    3.50,    '2026-03-01', '2026-12-31'),  -- HCl (hampir kedaluwarsa)
(4,  'NAOH-20260715-01', 3, 3, 2000.00, 1600.00, '2026-07-15', '2029-07-15'),  -- NaOH
(5,  'AKD-20260901-01', 4, 3, 100.00,  80.00,   '2026-09-01', NULL),          -- Akuades
(6,  'PP-20251201-01', 5, 3, 6.00,    0.00,    '2025-12-01', '2026-11-30'),  -- Fenolftalein (kedaluwarsa)
(7,  'KSW-20260810-01', 6, 3, 500.00,  400.00,  '2026-08-10', NULL),          -- Kertas saring
(8,  'SGT-20260810-01', 7, 3, 100.00,  70.00,   '2026-08-10', '2028-08-10'),  -- Sarung tangan
(9,  'KPH-20260920-01', 8, 3, 10.00,   8.00,    '2026-09-20', '2027-09-20'),  -- Kertas pH
(10, 'KLF-20250630-01', 9, 3, 2.00,    0.00,    '2025-06-30', '2026-06-30'),  -- Kloroform (kedaluwarsa, dimusnahkan)
(11, 'PP-20261115-01', 5, 3, 6.00,    6.00,    '2026-11-15', '2028-11-15');  -- Fenolftalein (batch baru)

-- -----------------------------------------------------
-- penyerahan
-- -----------------------------------------------------
INSERT INTO penyerahan (id_penyerahan, id_pengajuan, id_pengguna, waktu_penyerahan) VALUES
(1, 1, 3, '2026-10-14 07:30:00'),
(2, 2, 3, '2026-11-18 07:30:00');

-- -----------------------------------------------------
-- detail_penyerahan
-- -----------------------------------------------------
INSERT INTO detail_penyerahan (id_detail_penyerahan, id_penyerahan, id_detail_pengajuan, id_batch, jumlah_diserahkan) VALUES
-- Penyerahan 1
(1,  1, 1,  1, 2.00),
(2,  1, 2,  3, 1.00),
(3,  1, 3,  4, 200.00),
(4,  1, 4,  6, 2.00),
(5,  1, 5,  8, 30.00),
(6,  1, 6,  9, 2.00),
-- Penyerahan 2
(7,  2, 7,  4, 250.00),
(8,  2, 8,  5, 20.00),
(9,  2, 9,  7, 100.00),
(10, 2, 10, 6, 1.00);

-- -----------------------------------------------------
-- pengembalian (sisa bahan yang tidak terpakai saat praktikum)
-- -----------------------------------------------------
INSERT INTO pengembalian (id_pengembalian, id_detail_penyerahan, id_pengguna, jumlah_sisa, waktu_pengembalian) VALUES
(1, 1, 3, 0.50,  '2026-10-14 15:30:00'),  -- sisa etanol
(2, 3, 3, 50.00, '2026-10-14 15:30:00');  -- sisa NaOH

-- -----------------------------------------------------
-- kelola_stok (kedaluwarsa, tumpah, rusak, dll.)
-- -----------------------------------------------------
INSERT INTO kelola_stok (id_kelola, id_batch, id_pengguna, jumlah, alasan, waktu_kelola) VALUES
(1, 10, 3, 2.00, 'Kedaluwarsa, dimusnahkan',  '2026-07-01 10:00:00'),
(2, 3,  3, 0.50, 'Tumpah saat penggunaan',    '2026-11-05 11:00:00'),
(3, 6,  3, 3.00, 'Kedaluwarsa, dimusnahkan',  '2026-12-01 09:00:00');

-- -----------------------------------------------------
-- mutasi_stok (riwayat pergerakan stok per batch, urut waktu)
-- -----------------------------------------------------
INSERT INTO mutasi_stok (id_mutasi, id_batch, id_pengguna, id_detail_penyerahan, id_pengembalian, id_kelola, jenis_mutasi, sumber, jumlah, waktu_mutasi) VALUES
-- stok masuk & kelola stok awal
(1,  10, 3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    2.00,    '2025-06-30 09:00:00'),
(2,  6,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    6.00,    '2025-12-01 09:00:00'),
(3,  3,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    5.00,    '2026-03-01 09:00:00'),
(4,  1,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    10.00,   '2026-06-10 09:00:00'),
(5,  10, 3, NULL, NULL, 1,    'keluar', 'kelola_stok',  2.00,    '2026-07-01 10:00:00'),
(6,  4,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    2000.00, '2026-07-15 09:00:00'),
(7,  7,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    500.00,  '2026-08-10 09:00:00'),
(8,  8,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    100.00,  '2026-08-10 09:05:00'),
(9,  5,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    100.00,  '2026-09-01 09:00:00'),
(10, 9,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    10.00,   '2026-09-20 09:00:00'),
(11, 2,  3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    10.00,   '2026-10-05 09:00:00'),
-- penyerahan 1 (Kimia Dasar)
(12, 1,  3, 1,    NULL, NULL, 'keluar', 'penyerahan',   2.00,    '2026-10-14 07:30:00'),
(13, 3,  3, 2,    NULL, NULL, 'keluar', 'penyerahan',   1.00,    '2026-10-14 07:30:00'),
(14, 4,  3, 3,    NULL, NULL, 'keluar', 'penyerahan',   200.00,  '2026-10-14 07:30:00'),
(15, 6,  3, 4,    NULL, NULL, 'keluar', 'penyerahan',   2.00,    '2026-10-14 07:30:00'),
(16, 8,  3, 5,    NULL, NULL, 'keluar', 'penyerahan',   30.00,   '2026-10-14 07:30:00'),
(17, 9,  3, 6,    NULL, NULL, 'keluar', 'penyerahan',   2.00,    '2026-10-14 07:30:00'),
-- pengembalian dari praktikum 1
(18, 1,  3, NULL, 1,    NULL, 'masuk',  'pengembalian', 0.50,    '2026-10-14 15:30:00'),
(19, 4,  3, NULL, 2,    NULL, 'masuk',  'pengembalian', 50.00,   '2026-10-14 15:30:00'),
-- kelola stok HCl tumpah
(20, 3,  3, NULL, NULL, 2,    'keluar', 'kelola_stok',  0.50,    '2026-11-05 11:00:00'),
-- stok masuk batch fenolftalein baru
(21, 11, 3, NULL, NULL, NULL, 'masuk',  'stok_masuk',    6.00,    '2026-11-15 09:00:00'),
-- penyerahan 2 (Kimia Analitik)
(22, 4,  3, 7,    NULL, NULL, 'keluar', 'penyerahan',   250.00,  '2026-11-18 07:30:00'),
(23, 5,  3, 8,    NULL, NULL, 'keluar', 'penyerahan',   20.00,   '2026-11-18 07:30:00'),
(24, 7,  3, 9,    NULL, NULL, 'keluar', 'penyerahan',   100.00,  '2026-11-18 07:30:00'),
(25, 6,  3, 10,   NULL, NULL, 'keluar', 'penyerahan',   1.00,    '2026-11-18 07:30:00'),
-- kelola stok fenolftalein kedaluwarsa
(26, 6,  3, NULL, NULL, 3,    'keluar', 'kelola_stok',  3.00,    '2026-12-01 09:00:00');
