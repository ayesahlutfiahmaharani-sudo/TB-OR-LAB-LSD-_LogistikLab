-- =====================================================
-- LogistikLab - Database Schema (DDL)
-- DBMS : MySQL 8.x / MariaDB (InnoDB, utf8mb4)
-- =====================================================

CREATE DATABASE IF NOT EXISTS logistiklab
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE logistiklab;

-- -----------------------------------------------------
-- 1. pengguna
-- -----------------------------------------------------
CREATE TABLE pengguna (
  id_pengguna INT          NOT NULL AUTO_INCREMENT,
  nama        VARCHAR(100) NOT NULL,
  username    VARCHAR(50)  NOT NULL,
  password    VARCHAR(255) NOT NULL,
  peran       ENUM('dosen_asisten', 'laboran', 'kepala_lab') NOT NULL,
  PRIMARY KEY (id_pengguna),
  UNIQUE KEY uq_pengguna_username (username)
) ENGINE=InnoDB;

CREATE TABLE auth_token_revocations (
  jti        CHAR(36)          NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (jti),
  KEY idx_auth_token_revocations_expires_at (expires_at)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 2. bahan
-- -----------------------------------------------------
CREATE TABLE bahan (
  id_bahan      INT           NOT NULL AUTO_INCREMENT,
  nama_bahan    VARCHAR(100)  NOT NULL,
  kategori      ENUM('Bahan', 'Alat') NOT NULL,
  satuan        VARCHAR(20)   NOT NULL,
  batas_minimum DECIMAL(10,2) NOT NULL DEFAULT 0,
  status_aktif  BOOLEAN       NOT NULL DEFAULT TRUE,
  lokasi_simpan VARCHAR(100)  NULL,
  PRIMARY KEY (id_bahan),
  UNIQUE KEY uq_bahan_nama (nama_bahan),
  CONSTRAINT chk_bahan_batas_minimum CHECK (batas_minimum >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 3. pengajuan
-- -----------------------------------------------------
CREATE TABLE pengajuan (
  id_pengajuan      INT          NOT NULL AUTO_INCREMENT,
  id_pengaju        INT          NOT NULL,
  id_verifikator    INT          NULL,
  mata_praktikum    VARCHAR(100) NOT NULL,
  tanggal_praktikum DATE         NOT NULL,
  tanggal_pengajuan DATE         NOT NULL,
  status            ENUM('diajukan', 'disetujui', 'disetujui_sebagian', 'ditolak', 'diserahkan', 'dibatalkan')
                    NOT NULL DEFAULT 'diajukan',
  keterangan        TEXT         NULL,
  PRIMARY KEY (id_pengajuan),
  KEY idx_pengajuan_pengaju (id_pengaju),
  KEY idx_pengajuan_verifikator (id_verifikator),
  CONSTRAINT fk_pengajuan_pengaju
    FOREIGN KEY (id_pengaju) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pengajuan_verifikator
    FOREIGN KEY (id_verifikator) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_pengajuan_keterangan
    CHECK (status NOT IN ('disetujui_sebagian', 'ditolak') OR keterangan IS NOT NULL)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 4. detail_pengajuan
-- -----------------------------------------------------
CREATE TABLE detail_pengajuan (
  id_detail_pengajuan INT           NOT NULL AUTO_INCREMENT,
  id_pengajuan        INT           NOT NULL,
  id_bahan            INT           NOT NULL,
  jumlah_diminta      DECIMAL(10,2) NOT NULL,
  jumlah_disetujui    DECIMAL(10,2) NULL,
  PRIMARY KEY (id_detail_pengajuan),
  KEY idx_detail_pengajuan_pengajuan (id_pengajuan),
  KEY idx_detail_pengajuan_bahan (id_bahan),
  CONSTRAINT fk_detail_pengajuan_pengajuan
    FOREIGN KEY (id_pengajuan) REFERENCES pengajuan (id_pengajuan)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_detail_pengajuan_bahan
    FOREIGN KEY (id_bahan) REFERENCES bahan (id_bahan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_detail_pengajuan_diminta CHECK (jumlah_diminta > 0),
  CONSTRAINT chk_detail_pengajuan_disetujui CHECK (jumlah_disetujui IS NULL OR jumlah_disetujui >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 5. batch_bahan
-- -----------------------------------------------------
CREATE TABLE batch_bahan (
  id_batch           INT           NOT NULL AUTO_INCREMENT,
  kode_batch         VARCHAR(30)   NOT NULL,
  id_bahan           INT           NOT NULL,
  id_pengguna        INT           NOT NULL,
  jumlah_awal        DECIMAL(10,2) NOT NULL,
  stok_sisa          DECIMAL(10,2) NOT NULL,
  tanggal_masuk      DATE          NOT NULL,
  tanggal_kedaluwarsa DATE         NULL,
  PRIMARY KEY (id_batch),
  UNIQUE KEY uq_batch_kode_batch (kode_batch),
  KEY idx_batch_bahan (id_bahan),
  KEY idx_batch_pengguna (id_pengguna),
  KEY idx_batch_kedaluwarsa (tanggal_kedaluwarsa),
  CONSTRAINT fk_batch_bahan
    FOREIGN KEY (id_bahan) REFERENCES bahan (id_bahan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_batch_pengguna
    FOREIGN KEY (id_pengguna) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_batch_jumlah_awal CHECK (jumlah_awal > 0),
  CONSTRAINT chk_batch_stok_sisa CHECK (stok_sisa >= 0 AND stok_sisa <= jumlah_awal)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 6. penyerahan
-- -----------------------------------------------------
CREATE TABLE penyerahan (
  id_penyerahan    INT      NOT NULL AUTO_INCREMENT,
  id_pengajuan     INT      NOT NULL,
  id_pengguna      INT      NOT NULL,
  waktu_penyerahan DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_penyerahan),
  KEY idx_penyerahan_pengajuan (id_pengajuan),
  UNIQUE KEY uq_penyerahan_pengajuan (id_pengajuan),
  KEY idx_penyerahan_pengguna (id_pengguna),
  CONSTRAINT fk_penyerahan_pengajuan
    FOREIGN KEY (id_pengajuan) REFERENCES pengajuan (id_pengajuan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_penyerahan_pengguna
    FOREIGN KEY (id_pengguna) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 7. detail_penyerahan
-- -----------------------------------------------------
CREATE TABLE detail_penyerahan (
  id_detail_penyerahan INT           NOT NULL AUTO_INCREMENT,
  id_penyerahan        INT           NOT NULL,
  id_detail_pengajuan  INT           NOT NULL,
  id_batch             INT           NOT NULL,
  jumlah_diserahkan    DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (id_detail_penyerahan),
  KEY idx_detail_penyerahan_penyerahan (id_penyerahan),
  KEY idx_detail_penyerahan_detail_pengajuan (id_detail_pengajuan),
  KEY idx_detail_penyerahan_batch (id_batch),
  CONSTRAINT fk_detail_penyerahan_penyerahan
    FOREIGN KEY (id_penyerahan) REFERENCES penyerahan (id_penyerahan)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_detail_penyerahan_detail_pengajuan
    FOREIGN KEY (id_detail_pengajuan) REFERENCES detail_pengajuan (id_detail_pengajuan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_detail_penyerahan_batch
    FOREIGN KEY (id_batch) REFERENCES batch_bahan (id_batch)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_detail_penyerahan_jumlah CHECK (jumlah_diserahkan > 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 8. pengembalian
-- -----------------------------------------------------
CREATE TABLE pengembalian (
  id_pengembalian      INT           NOT NULL AUTO_INCREMENT,
  id_detail_penyerahan INT           NOT NULL,
  id_pengguna          INT           NOT NULL,
  jumlah_sisa          DECIMAL(10,2) NOT NULL,
  waktu_pengembalian   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_pengembalian),
  KEY idx_pengembalian_detail_penyerahan (id_detail_penyerahan),
  KEY idx_pengembalian_pengguna (id_pengguna),
  CONSTRAINT fk_pengembalian_detail_penyerahan
    FOREIGN KEY (id_detail_penyerahan) REFERENCES detail_penyerahan (id_detail_penyerahan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pengembalian_pengguna
    FOREIGN KEY (id_pengguna) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_pengembalian_jumlah CHECK (jumlah_sisa >= 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 9. kelola_stok
-- -----------------------------------------------------
CREATE TABLE kelola_stok (
  id_kelola     INT           NOT NULL AUTO_INCREMENT,
  id_batch      INT           NOT NULL,
  id_pengguna   INT           NOT NULL,
  jumlah        DECIMAL(10,2) NOT NULL,
  alasan        VARCHAR(100)  NOT NULL,
  waktu_kelola  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_kelola),
  KEY idx_kelola_batch (id_batch),
  KEY idx_kelola_pengguna (id_pengguna),
  CONSTRAINT fk_kelola_batch
    FOREIGN KEY (id_batch) REFERENCES batch_bahan (id_batch)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_kelola_pengguna
    FOREIGN KEY (id_pengguna) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_kelola_jumlah CHECK (jumlah > 0)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 10. mutasi_stok
-- -----------------------------------------------------
CREATE TABLE mutasi_stok (
  id_mutasi            INT           NOT NULL AUTO_INCREMENT,
  id_batch             INT           NOT NULL,
  id_pengguna          INT           NOT NULL,
  id_detail_penyerahan INT           NULL,
  id_pengembalian      INT           NULL,
  id_kelola            INT           NULL,
  jenis_mutasi         ENUM('masuk', 'keluar') NOT NULL,
  sumber               ENUM('batch_baru', 'penyerahan', 'pengembalian', 'penyesuaian')
                       NOT NULL,
  jumlah               DECIMAL(10,2) NOT NULL,
  waktu_mutasi         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_mutasi),
  KEY idx_mutasi_batch (id_batch),
  KEY idx_mutasi_pengguna (id_pengguna),
  KEY idx_mutasi_detail_penyerahan (id_detail_penyerahan),
  KEY idx_mutasi_pengembalian (id_pengembalian),
  KEY idx_mutasi_kelola (id_kelola),
  CONSTRAINT fk_mutasi_batch
    FOREIGN KEY (id_batch) REFERENCES batch_bahan (id_batch)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_pengguna
    FOREIGN KEY (id_pengguna) REFERENCES pengguna (id_pengguna)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_detail_penyerahan
    FOREIGN KEY (id_detail_penyerahan) REFERENCES detail_penyerahan (id_detail_penyerahan)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_pengembalian
    FOREIGN KEY (id_pengembalian) REFERENCES pengembalian (id_pengembalian)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_mutasi_kelola
    FOREIGN KEY (id_kelola) REFERENCES kelola_stok (id_kelola)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_mutasi_jumlah CHECK (jumlah > 0)
) ENGINE=InnoDB;
