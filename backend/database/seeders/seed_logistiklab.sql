-- LogistikLab: data bahan dan alat
-- PERINGATAN: menghapus semua data bahan, stok, pengajuan, penyerahan, dan pengembalian.
-- Tabel pengguna tidak diubah. Backup dulu, dan coba di database uji.
-- Ganti nama database di bawah jika perlu.
USE logistiklab;

BEGIN;

DELETE FROM mutasi_stok;
DELETE FROM pengembalian;
DELETE FROM kelola_stok;
DELETE FROM detail_penyerahan;
DELETE FROM penyerahan;
DELETE FROM batch_bahan;
DELETE FROM detail_pengajuan;
DELETE FROM pengajuan;
DELETE FROM bahan;

SET @laboran = (SELECT MIN(id_pengguna) FROM pengguna WHERE peran = 'laboran');

INSERT INTO bahan (nama_bahan, kategori, satuan, batas_minimum, lokasi_simpan) VALUES
  ('Boric acid', 'Bahan', 'g', 300, 'Chem Store - Inorg'),
  ('Calcium hydroxide', 'Bahan', 'g', 1000, 'Chem Store - Inorg'),
  ('Copper sulphate', 'Bahan', 'g', 40, 'Chem Store - Inorg'),
  ('Potassium iodide', 'Bahan', 'g', 100, 'Chem Store - Inorg'),
  ('Sodium hydroxide pellets', 'Bahan', 'g', 160, 'Chem Store - Inorg'),
  ('Sodium carbonate (anhydrous)', 'Bahan', 'g', 180, 'Chem Store - Inorg'),
  ('Sodium thiosulphate (5H2O)', 'Bahan', 'g', 600, 'Chem Store - Inorg'),
  ('Magnesium sulphate heptahydrate', 'Bahan', 'g', 400, 'Chem Store - Inorg'),
  ('Potassium sulphate', 'Bahan', 'g', 600, 'Chem Store - Inorg'),
  ('Zinc oxide', 'Bahan', 'g', 220, 'Chem Store - Inorg'),
  ('Citric acid', 'Bahan', 'g', 200, 'Chem Store - Org'),
  ('Glycine', 'Bahan', 'g', 10, 'Chem Store - Org'),
  ('L-ascorbic acid (vitamin C)', 'Bahan', 'g', 40, 'Chem Store - Org'),
  ('Activated charcoal', 'Bahan', 'g', 190, 'Chem Store - Inorg'),
  ('Silver sulphate', 'Bahan', 'g', 4, 'Chem Store - Inorg'),
  ('Ethyl acetate', 'Bahan', 'mL', 400, 'Flammable liquids'),
  ('Propan-2-ol', 'Bahan', 'mL', 40, 'Flammable liquids'),
  ('Hexane', 'Bahan', 'mL', 100, 'Flammable liquids'),
  ('Methanol (demonstration)', 'Bahan', 'mL', 800, 'Flammable liquids'),
  ('Diethyl ether', 'Bahan', 'mL', 100, 'Flammable liquids'),
  ('Magnesium turnings', 'Bahan', 'g', 250, 'Flammable solids'),
  ('Calcium hypochlorite', 'Bahan', 'g', 200, 'Oxidisers'),
  ('Potassium chlorate', 'Bahan', 'g', 300, 'Oxidisers'),
  ('Phenolphthalein solution', 'Bahan', 'mL', 200, 'Indicators'),
  ('Ferroin solution', 'Bahan', 'mL', 40, 'Indicators'),
  ('Thymol blue solution', 'Bahan', 'mL', 80, 'Indicators'),
  ('Hydrochloric acid 1 M', 'Bahan', 'mL', 400, 'Solution Store'),
  ('Sodium hydroxide 1 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('Sulfuric acid 1 M', 'Bahan', 'mL', 400, 'Solution Store'),
  ('Silver nitrate 0.1 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('EDTA sodium salt 0.1 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('Potassium iodide 0.1 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('Sodium thiosulphate 0.1 M', 'Bahan', 'mL', 400, 'Solution Store'),
  ('Iodine solution 0.02 M', 'Bahan', 'mL', 400, 'Solution Store'),
  ('Citric acid 1 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('Potassium permanganate 0.02 M', 'Bahan', 'mL', 200, 'Solution Store'),
  ('Kertas saring Whatman No. 1', 'Alat', 'pcs', 100, 'Rak Alat'),
  ('Sarung tangan nitril', 'Alat', 'pcs', 100, 'Rak Alat'),
  ('Masker medis', 'Alat', 'pcs', 50, 'Rak Alat'),
  ('Pipet tetes plastik', 'Alat', 'pcs', 50, 'Rak Alat'),
  ('Tip mikropipet 1000 uL', 'Alat', 'pcs', 200, 'Rak Alat'),
  ('Tabung reaksi', 'Alat', 'pcs', 30, 'Rak Alat'),
  ('Cawan petri sekali pakai', 'Alat', 'pcs', 40, 'Rak Alat'),
  ('Tabung sentrifus 15 mL', 'Alat', 'pcs', 40, 'Rak Alat');

INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-001', id_bahan, @laboran, 1500, 1500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Boric acid';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-002', id_bahan, @laboran, 5000, 5000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Calcium hydroxide';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-003', id_bahan, @laboran, 500, 500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Calcium hydroxide';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-004', id_bahan, @laboran, 200, 200, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Copper sulphate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-005', id_bahan, @laboran, 500, 500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Potassium iodide';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-006', id_bahan, @laboran, 800, 800, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Sodium hydroxide pellets';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-007', id_bahan, @laboran, 900, 900, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Sodium carbonate (anhydrous)';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-008', id_bahan, @laboran, 3000, 3000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Sodium thiosulphate (5H2O)';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-009', id_bahan, @laboran, 2000, 2000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Magnesium sulphate heptahydrate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-010', id_bahan, @laboran, 3000, 3000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Potassium sulphate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-011', id_bahan, @laboran, 1100, 1100, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Zinc oxide';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-012', id_bahan, @laboran, 1000, 1000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Citric acid';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-013', id_bahan, @laboran, 50, 50, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Glycine';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-014', id_bahan, @laboran, 200, 200, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'L-ascorbic acid (vitamin C)';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-015', id_bahan, @laboran, 950, 950, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Activated charcoal';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-016', id_bahan, @laboran, 20, 20, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Silver sulphate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-017', id_bahan, @laboran, 2000, 2000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Ethyl acetate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-018', id_bahan, @laboran, 200, 200, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Propan-2-ol';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-019', id_bahan, @laboran, 500, 500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Hexane';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-020', id_bahan, @laboran, 4000, 4000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Methanol (demonstration)';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-021', id_bahan, @laboran, 500, 500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Diethyl ether';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-022', id_bahan, @laboran, 1250, 1250, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Magnesium turnings';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-023', id_bahan, @laboran, 1000, 1000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Calcium hypochlorite';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-024', id_bahan, @laboran, 1500, 1500, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Potassium chlorate';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-025', id_bahan, @laboran, 1000, 1000, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Phenolphthalein solution';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-026', id_bahan, @laboran, 200, 200, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Ferroin solution';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-027', id_bahan, @laboran, 400, 400, '2018-01-01', '2028-01-01' FROM bahan WHERE nama_bahan = 'Thymol blue solution';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-028', id_bahan, @laboran, 2000, 2000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'Hydrochloric acid 1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-029', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'Sodium hydroxide 1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-030', id_bahan, @laboran, 2000, 2000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'Sulfuric acid 1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-031', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'Silver nitrate 0.1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-032', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'EDTA sodium salt 0.1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-033', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2044-01-01' FROM bahan WHERE nama_bahan = 'Potassium iodide 0.1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-034', id_bahan, @laboran, 2000, 2000, '2024-01-01', '2024-05-01' FROM bahan WHERE nama_bahan = 'Sodium thiosulphate 0.1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-035', id_bahan, @laboran, 2000, 2000, '2024-01-01', '2025-01-01' FROM bahan WHERE nama_bahan = 'Iodine solution 0.02 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-036', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2024-09-01' FROM bahan WHERE nama_bahan = 'Citric acid 1 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-037', id_bahan, @laboran, 1000, 1000, '2024-01-01', '2026-01-01' FROM bahan WHERE nama_bahan = 'Potassium permanganate 0.02 M';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-038', id_bahan, @laboran, 500, 500, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Kertas saring Whatman No. 1';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-039', id_bahan, @laboran, 400, 400, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Sarung tangan nitril';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-040', id_bahan, @laboran, 300, 300, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Masker medis';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-041', id_bahan, @laboran, 250, 250, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Pipet tetes plastik';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-042', id_bahan, @laboran, 1000, 1000, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Tip mikropipet 1000 uL';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-043', id_bahan, @laboran, 150, 150, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Tabung reaksi';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-044', id_bahan, @laboran, 200, 200, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Cawan petri sekali pakai';
INSERT INTO batch_bahan (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
  SELECT 'IMP-045', id_bahan, @laboran, 200, 200, '2026-12-23', NULL FROM bahan WHERE nama_bahan = 'Tabung sentrifus 15 mL';

INSERT INTO mutasi_stok (id_batch, id_pengguna, jenis_mutasi, sumber, jumlah)
  SELECT id_batch, id_pengguna, 'masuk', 'batch_baru', jumlah_awal FROM batch_bahan;

COMMIT;

-- Cegah nama bahan duplikat (cukup dijalankan sekali)
ALTER TABLE bahan ADD UNIQUE KEY uq_bahan_nama (nama_bahan);
