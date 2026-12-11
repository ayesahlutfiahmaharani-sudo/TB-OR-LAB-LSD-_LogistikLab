ALTER TABLE mutasi_stok
  MODIFY COLUMN sumber ENUM(
    'stok_masuk',
    'batch_baru',
    'penyerahan',
    'pengembalian',
    'kelola_stok',
    'penyesuaian'
  ) NOT NULL;

UPDATE mutasi_stok
SET sumber = CASE sumber
  WHEN 'stok_masuk' THEN 'batch_baru'
  WHEN 'kelola_stok' THEN 'penyesuaian'
  ELSE sumber
END
WHERE sumber IN ('stok_masuk', 'kelola_stok');

ALTER TABLE mutasi_stok
  MODIFY COLUMN sumber ENUM(
    'batch_baru',
    'penyerahan',
    'pengembalian',
    'penyesuaian'
  ) NOT NULL;
