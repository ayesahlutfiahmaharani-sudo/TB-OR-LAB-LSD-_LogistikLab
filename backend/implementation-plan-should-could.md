# Implementation Plan: Fitur Should dan Could

**Tanggal**: 2026-12-11 | **Spesifikasi**: `backend/README.md`, `docs/perencanaan/PRD_LogistikLab.md`, `docs/perencanaan/KONTEKS-PROJECT.md`, `docs/api/openapi.yaml`, `backend/database/migrations/schema.sql`

## Ringkasan

Rencana ini melengkapi tiga fitur Should (FR-07, FR-12, FR-13) dan tiga fitur Could (FR-10, FR-11, FR-14) setelah alur Must tetap stabil.

Status awal yang diketahui:
- FR-12 pembatalan sudah memiliki route/controller/service.
- FR-10 riwayat pengajuan sudah didukung oleh `GET /api/v1/pengajuan` untuk pemilik Dosen/Asisten dan filter status/tanggal.
- FR-07, FR-13, dan FR-14 memiliki skema/kontrak atau tabel pendukung, tetapi belum memiliki route/service implementasi lengkap.
- FR-11 belum memiliki implementasi endpoint ekspor.
- FR-13 dan FR-14 wajib memakai transaksi serta mencatat mutasi stok atomik.

## Konteks Teknis

- **Bahasa/Runtime**: JavaScript ES modules, Node.js LTS.
- **Framework**: Express 5, Zod, mysql2/promise.
- **Database**: MySQL/MariaDB/InnoDB.
- **Autentikasi**: Bearer JWT; middleware auth dan role.
- **Lapisan**: routes -> controllers -> services -> pool/connection.
- **Respons**: `{ status, data, meta }` sesuai OpenAPI.
- **Integritas**: perubahan stok dan audit mutasi dilakukan dalam satu transaksi; baris batch dikunci dengan `SELECT ... FOR UPDATE`.
- **Ekspor**: FR-11 memakai data laporan yang sama dengan `GET /laporan/mutasi`; implementasi PDF/XLSX memerlukan library yang disepakati.

## Pemeriksaan Prinsip

- **Kontrak API**: seluruh path, query, payload, role, dan HTTP status harus tetap mengikuti OpenAPI.
- **Prioritas**: Should diprioritaskan sebelum Could.
- **Lapisan aplikasi**: controller memvalidasi HTTP/input; service memegang aturan bisnis; model/query tidak boleh berada di route/controller.
- **Integritas data**: stok tidak boleh negatif, pengembalian tidak boleh melebihi jumlah diserahkan, dan semua perubahan stok disertai mutasi.
- **Keamanan**: pembatalan dan riwayat dibatasi pemilik Dosen/Asisten; ekspor dan laporan dibatasi Kepala Lab.
- **Konstitusi repository**: tidak ada `constitution.md` atau project topology; prinsip berasal dari README, PRD, konteks proyek, OpenAPI, dan schema.

## Pedoman yang Diterapkan

- Tidak ada guideline framework/migrasi yang relevan karena fitur dikembangkan pada Node.js/Express yang sudah disepakati.
- Gunakan Zod untuk payload/query.
- Gunakan parameterized SQL dan transaksi InnoDB.
- Pertahankan enum dan nama field yang sudah didefinisikan di OpenAPI.
- Jangan menambah scope Won't Have atau integrasi pihak ketiga.

## Langkah Implementasi

### Langkah 1.1: [Cross-cutting] Normalisasi kontrak dan gap implementasi
- **Requirements**: REQ-FR-07, REQ-FR-10, REQ-FR-11, REQ-FR-12, REQ-FR-13, REQ-FR-14.
- **Description**: Pastikan semua endpoint Should/Could memiliki Zod schema, role, HTTP status, pagination, response binary/JSON, dan error handler konsisten. Buat matriks baseline untuk menandai FR-12 dan FR-10 sebagai verifikasi/penguatan, sementara FR-07, FR-11, FR-13, dan FR-14 sebagai implementasi baru atau pelengkap.

### Langkah 2.1: [Cross-cutting] FR-07 Peringatan kedaluwarsa
- **Requirements**: REQ-FR-07, REQ-BR-10.
- **Description**: Implementasikan `GET /peringatan/kedaluwarsa` untuk role Laboran. Hanya batch dengan `stok_sisa > 0`; kelompokkan menjadi `sudah_kedaluwarsa` jika tanggal kedaluwarsa sebelum hari ini, `mendekati` jika <= 30 hari, dan `aman` jika > 30 hari.

### Langkah 3.1: [US1] FR-12 Pembatalan pengajuan
- **Requirements**: REQ-FR-12, REQ-BR-02.
- **Description**: Verifikasi `POST /pengajuan/:id_pengajuan/batal`: hanya pemilik Dosen/Asisten, status awal `diajukan`, update atomik ke `dibatalkan`, 403 untuk ownership, 404 untuk tidak ditemukan, dan 409 untuk status tidak dapat dibatalkan.

### Langkah 4.1: [Cross-cutting] FR-13 Penyesuaian stok
- **Requirements**: REQ-FR-13, REQ-BR-11, REQ-NFR-03.
- **Description**: Implementasikan daftar dan pencatatan penyesuaian pada batch. Payload memuat `id_batch`, `jenis=tambah|kurang`, `jumlah>0`, dan `alasan` 3-100 karakter. Tambah/kurangi stok dalam transaksi, kunci baris batch, tolak pengurangan yang menghasilkan negatif dengan 422, dan catat mutasi masuk/keluar sumber `penyesuaian`.

### Langkah 5.1: [US2] FR-10 Riwayat pengajuan
- **Requirements**: REQ-FR-10, REQ-FR-09.
- **Description**: Pastikan `GET /pengajuan` berfungsi sebagai riwayat pemilik Dosen/Asisten dan mendukung semua status serta rentang `tanggal_praktikum`. Dosen/Asisten hanya menerima pengajuan miliknya; Laboran dapat melihat semua pengajuan sesuai kontrak; pagination tetap maksimum 100.

### Langkah 6.1: [US3] FR-11 Ekspor laporan mutasi
- **Requirements**: REQ-FR-11, REQ-FR-08.
- **Description**: Implementasikan `GET /laporan/mutasi/export?tahun_ajaran=...&semester=...&format=pdf|xlsx` hanya untuk Kepala Lab. Gunakan periode dan perhitungan yang sama dengan laporan JSON, tambahkan library PDF/XLSX setelah menambahkan manifest dependency, dan pastikan content type serta nama file benar.

### Langkah 7.1: [Cross-cutting] FR-14 Pengembalian bahan
- **Requirements**: REQ-FR-14, REQ-BR-12, REQ-NFR-03.
- **Description**: Implementasikan daftar dan pencatatan pengembalian untuk role Laboran. Setiap item referensi `id_detail_penyerahan` dan `jumlah_sisa>0`; kunci batch asal/detail penyerahan; jumlah total pengembalian per detail tidak boleh melebihi `jumlah_diserahkan`; tambahkan stok ke batch asal dan catat mutasi masuk sumber `pengembalian` dalam satu transaksi.

### Langkah 8.1: [Cross-cutting] Pengujian dan validasi akhir
- **Requirements**: REQ-FR-07, REQ-FR-10, REQ-FR-11, REQ-FR-12, REQ-FR-13, REQ-FR-14, REQ-BR-02, REQ-BR-10, REQ-BR-11, REQ-BR-12, REQ-NFR-03.
- **Description**: Jalankan unit/contract test untuk role, validasi payload, status HTTP, transaksi, mutasi, pagination, dan response ekspor. Jalankan uji MySQL transaksi/penguncian bila tersedia.

## Struktur yang Ditargetkan

```text
backend/src/
  controllers/
    pengajuanController.js
    peringatanController.js
    laporanController.js
    stokController.js
  routes/
    pengajuanRoutes.js
    peringatanRoutes.js
    laporanRoutes.js
    stokRoutes.js
  services/
    pengajuanService.js
    peringatanService.js
    laporanService.js
    stokService.js
backend/tests/
  pengajuan.test.js
  peringatan.test.js
  laporan.test.js
  stok.test.js
backend/checkpoints/
  should-could-spec-to-plan.yaml
  should-could-plan-to-tasks.yaml
backend/implementation-plan-should-could.md
backend/package.json
backend/package-lock.json
```

Tidak ada migration baru yang diperkirakan untuk FR-13/FR-14 karena tabel `kelola_stok`, `pengembalian`, dan `mutasi_stok` sudah ada. Tetap buat migration jika kontrak implementasi menemukan kolom yang belum tersedia.

## Strategi Pengujian

- **appType**: API-only REST.
- **Critical user journeys**:
  1. Laboran melihat batch kedaluwarsa yang dipisah menjadi sudah kedaluwarsa/mendekati/aman.
  2. Dosen/Asisten membatalkan hanya pengajuan miliknya yang berstatus `diajukan`.
  3. Laboran menambah/mengurangi batch dengan alasan dan mutasi yang konsisten.
  4. Dosen/Asisten melihat riwayat pengajuan miliknya dengan filter/pagination.
  5. Kepala Lab mengekspor laporan semester dalam PDF/XLSX dengan data setara JSON.
  6. Laboran mengembalikan bahan ke batch asal tanpa melebihi jumlah yang pernah diserahkan.
- **primaryValidationStack**: Vitest + Supertest; MySQL test untuk transaksi dan locking bila tersedia.
- **fallbackMatrix**:
  - `infra-tier`: MySQL test lokal -> mock pool Vitest.
  - `export-validation`: generate file dari fixture -> validasi signature/content; browser tidak dibutuhkan.
- **Acceptance criteria**: seluruh role dan ownership benar; semua batas waktu/status terpenuhi; stok tidak negatif; mutasi seimbang; ekspor menghasilkan PDF/XLSX yang dapat dibaca; respons dan HTTP status cocok OpenAPI.

## Tahapan dan Task

### Fase 1: Fondasi kontrak dan inventaris gap
- [ ] T001 [Cross-cutting] [Plan:1.1] Audit endpoint FR-07/10/11/12/13/14 terhadap `docs/api/openapi.yaml` dan catat gap implementasi pada `backend/src/routes/`, `backend/src/controllers/`, dan `backend/src/services/`.
- [ ] T002 [Cross-cutting] [Plan:1.1] Tambahkan Zod schema yang hilang untuk filter riwayat, penyesuaian, pengembalian, kedaluwarsa, dan parameter ekspor pada controller terkait.
- [ ] T003 [Cross-cutting] [Plan:1.1] Samakan format 400/401/403/404/422/409, pagination, decimal, dan nama field dengan OpenAPI.

### Fase 2: FR-07 Peringatan kedaluwarsa
- [x] T004 [P] [US1] [Plan:2.1] Implementasikan pengelompokan batch berdasarkan stok > 0 dan status tanggal kedaluwarsa di `backend/src/services/peringatanService.js`.
- [x] T005 [P] [US1] [Plan:2.1] Tambahkan route/controller `GET /peringatan/kedaluwarsa` untuk role Laboran di `backend/src/routes/peringatanRoutes.js` dan `backend/src/controllers/peringatanController.js`.
- [x] T006 [P] [US1] [Plan:2.1,8.1] Tambahkan tes sudah kedaluwarsa, mendekati 30 hari, aman, tanpa kedaluwarsa, stok nol, dan role di `backend/tests/peringatan.test.js`.

### Fase 3: FR-12 Pembatalan pengajuan
- [x] T007 [P] [US1] [Plan:3.1] Tambahkan atau perkuat penguncian baris dan validasi status/pemilik pada `cancelPengajuan` di `backend/src/services/pengajuanService.js`.
- [x] T008 [P] [US1] [Plan:3.1] Pastikan route/controller pembatalan memakai role `dosen_asisten`, 403 ownership, 404 tidak ada, dan 409 status tidak `diajukan` di `backend/src/routes/pengajuanRoutes.js` dan `backend/src/controllers/pengajuanController.js`.
- [x] T009 [P] [US1] [Plan:3.1,8.1] Tambahkan tes pembatalan sukses dan penolakan oleh pemilik/status/role di `backend/tests/pengajuan.test.js`.

### Fase 4: FR-13 Penyesuaian stok
- [x] T010 [P] [US2] [Plan:4.1] Tambahkan controller/schema untuk daftar dan pencatatan penyesuaian di `backend/src/controllers/stokController.js`.
- [x] T011 [P] [US2] [Plan:4.1] Implementasikan query/filter/pagination penyesuaian beserta join batch/bahan/pengguna di `backend/src/services/stokService.js`.
- [x] T012 [US2] [Plan:4.1] Implementasikan transaksi tambah/kurang batch dengan `SELECT ... FOR UPDATE`, validasi alasan, pengurangan negatif 422, dan update `stok_sisa`.
- [x] T013 [US2] [Plan:4.1] Catat mutasi masuk/keluar sumber `penyesuaian` pada transaksi yang sama dan kembalikan `stok_sisa_baru`.
- [x] T014 [P] [US2] [Plan:4.1] Tambahkan route GET/POST pada `backend/src/routes/stokRoutes.js`; batasi GET ke Laboran/Kepala Lab dan POST ke Laboran.
- [x] T015 [P] [US2] [Plan:4.1,8.1] Tambahkan tes tambah, kurang valid, kurang melebihi stok, alasan invalid, role, dan rollback di `backend/tests/stok.test.js`.

### Fase 5: FR-10 Riwayat pengajuan
- [x] T016 [P] [US2] [Plan:5.1] Verifikasi filter status/tanggal/pagination pada `pengajuanListQuerySchema` dan `buildListFilters` di `backend/src/controllers/pengajuanController.js` dan `backend/src/services/pengajuanService.js`.
- [x] T017 [P] [US2] [Plan:5.1] Pastikan Dosen/Asisten hanya melihat pengajuan miliknya serta detail pemilik ditolak untuk pengguna lain di `backend/src/services/pengajuanService.js`.
- [x] T018 [P] [US2] [Plan:5.1,8.1] Tambahkan tes riwayat semua status, rentang tanggal, kepemilikan, dan pagination di `backend/tests/pengajuan.test.js`.

### Fase 6: FR-11 Ekspor laporan mutasi
- [x] T019 [US3] [Plan:6.1] Tambahkan dependency PDF dan XLSX yang disepakati ke `backend/package.json`, lalu sinkronkan `backend/package-lock.json`.
- [x] T020 [US3] [Plan:6.1] Tambahkan Zod schema untuk `tahun_ajaran`, `semester`, dan `format=pdf|xlsx` pada `backend/src/controllers/laporanController.js`.
- [x] T021 [US3] [Plan:6.1] Ekstrak atau reuse service perhitungan periode laporan agar output JSON dan ekspor memakai data serta rumus yang sama di `backend/src/services/laporanService.js`.
- [x] T022 [US3] [Plan:6.1] Implementasikan generator PDF dan XLSX beserta content type/nama file pada `backend/src/controllers/laporanController.js`.
- [x] T023 [P] [US3] [Plan:6.1] Tambahkan route GET `/laporan/mutasi/export` hanya untuk role Kepala Lab di `backend/src/routes/laporanRoutes.js`.
- [x] T024 [P] [US3] [Plan:6.1,8.1] Tambahkan tes format, parameter invalid, role, content type, dan kesetaraan data JSON/ekspor di `backend/tests/laporan.test.js`.

### Fase 7: FR-14 Pengembalian bahan
- [x] T025 [P] [US3] [Plan:7.1] Tambahkan controller/schema daftar/pencatatan pengembalian beserta validasi item ganda di `backend/src/controllers/stokController.js`.
- [x] T026 [P] [US3] [Plan:7.1] Implementasikan query daftar pengembalian dengan join detail penyerahan, batch, dan pagination di `backend/src/services/stokService.js`.
- [x] T027 [US3] [Plan:7.1] Implementasikan transaksi pengembalian: kunci detail/batch, validasi total jumlah_sisa, tambah `stok_sisa`, dan catat mutasi masuk sumber `pengembalian`.
- [x] T028 [P] [US3] [Plan:7.1] Tambahkan route GET/POST `/pengembalian` pada `backend/src/routes/stokRoutes.js`, batasi role Laboran.
- [x] T029 [P] [US3] [Plan:7.1,8.1] Tambahkan tes jumlah melebihi penyerahan, detail tidak ada, validasi jumlah, batch asal, mutasi, dan rollback di `backend/tests/stok.test.js`.

### Fase 8: Pengujian dan validasi akhir
- [x] T030 [P] [Cross-cutting] [Plan:8.1] Jalankan contract test untuk seluruh endpoint Should/Could dan verifikasi respons 400/401/403/404/409/422/201/200.
- [x] T031 [P] [Cross-cutting] [Plan:4.1,7.1,8.1] Jalankan uji integrasi MySQL untuk transaksi penyesuaian/pengembalian bersamaan dan pastikan stok tidak negatif serta mutasi seimbang.
- [x] T032 [Cross-cutting] [Plan:1.1,8.1] Jalankan `npm test` dari `backend/`, perbaiki kegagalan, lalu cocokkan endpoint final dengan `docs/api/openapi.yaml`.

## Pemetaan Requirement

| REQ ID | Deskripsi | Plan Items | Bukti Implementasi |
|--------|-------------|------------|---------------------|
| REQ-FR-07 | Peringatan dan pengelompokan kedaluwarsa | 1.1, 2.1, 8.1 | `peringatanRoutes.js`, `peringatanService.js`, `peringatan.test.js` |
| REQ-FR-12 | Pembatalan pengajuan hanya saat Diajukan | 1.1, 3.1, 8.1 | `pengajuanRoutes.js`, `pengajuanService.js`, `pengajuan.test.js` |
| REQ-FR-13 | Penyesuaian stok tambah/kurang dengan alasan | 1.1, 4.1, 8.1 | `stokRoutes.js`, `stokService.js`, `stok.test.js` |
| REQ-FR-10 | Riwayat pengajuan pemilik | 1.1, 5.1, 8.1 | `pengajuanController.js`, `pengajuanService.js`, `pengajuan.test.js` |
| REQ-FR-11 | Ekspor laporan mutasi PDF/XLSX | 1.1, 6.1, 8.1 | `laporanRoutes.js`, `laporanController.js`, `laporanService.js`, `laporan.test.js` |
| REQ-FR-14 | Pengembalian bahan ke batch asal | 1.1, 7.1, 8.1 | `stokRoutes.js`, `stokService.js`, `stok.test.js` |
| REQ-BR-02 | Pembatalan hanya status Diajukan | 3.1, 8.1 | validasi pembatalan dan tes status |
| REQ-BR-10 | Peringatan kedaluwarsa <= 30 hari | 2.1, 8.1 | pengelompokan batch dan tes batas tanggal |
| REQ-BR-11 | Penyesuaian wajib beralasan | 4.1, 8.1 | Zod schema dan validasi service |
| REQ-BR-12 | Pengembalian menjadi mutasi masuk dan terbatas | 7.1, 8.1 | transaksi pengembalian dan tes batas total |
| REQ-NFR-03 | Stok tidak negatif dan perubahan tercatat | 4.1, 7.1, 8.1 | locking transaksi dan mutasi penyesuaian/pengembalian |
