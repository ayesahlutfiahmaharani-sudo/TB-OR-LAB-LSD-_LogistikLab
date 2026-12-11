# Implementation Plan: Pengajuan dan Verifikasi Permintaan

**Tanggal**: 2026-12-10 | **Spesifikasi**: `docs/perencanaan/PRD_LogistikLab.md`, `docs/api/openapi.yaml`, `backend/README.md`

## Ringkasan

Implementasikan alur backend dari pengajuan oleh Dosen/Asisten sampai verifikasi oleh Laboran. Rencana mencakup daftar, detail, pembuatan, pembatalan, dan verifikasi pengajuan. Keputusan verifikasi memvalidasi kepemilikan peran, status pengajuan, detail item, ketersediaan stok, keterangan wajib, dan konsistensi semua penulisan dalam satu transaksi.

## Konteks Teknis

- **Bahasa/Runtime**: JavaScript ES modules, Node.js LTS.
- **Dependensi utama**: Express 5, mysql2, Zod, JWT, Vitest, dan Supertest.
- **Penyimpanan**: MySQL/MariaDB, tabel `pengajuan`, `detail_pengajuan`, `bahan`, dan `batch_bahan` pada `backend/database/migrations/schema.sql`.
- **API**: base `/api/v1`, autentikasi Bearer JWT, respons sukses/error sesuai OpenAPI.
- **Testing**: Vitest dan Supertest; mock `pool` untuk contract test, dengan transaksi uji yang dapat dijalankan terhadap database test.
- **Platform target**: REST API untuk web desktop/mobile responsif.
- **Tujuan performa**: daftar/detail tetap ter-paginate dan query terindeks.
- **Kendala**: tidak ada perubahan skema untuk fitur inti karena tabel dan enum yang dibutuhkan sudah tersedia; semua endpoint tetap memakai parameterized query dan mengikuti satuan bahan.

## Pemeriksaan Prinsip

- **Kontrak API**: lulus. Path, payload, enum status, role, dan HTTP status mengikuti OpenAPI.
- **Lapisan aplikasi**: lulus. Mengikuti routes -> controllers -> services -> models/query pool yang sudah dipakai; aturan bisnis tetap berada di service.
- **Keamanan**: lulus. Role diverifikasi dari pengguna database, field role tidak diterima, dan kepemilikan pengajuan dicek secara eksplisit.
- **Integritas data**: lulus. Pembuatan/pembatalan/verifikasi yang mengubah status atau detail dilakukan dalam transaksi atau update atomik yang konsisten.
- **Konstitusi repository**: tidak ada `constitution.md`; prinsip di atas berasal dari `backend/README.md`, PRD, OpenAPI, dan schema saat ini.

## Pedoman yang Diterapkan

- Tidak ada migration guideline atau transformation guideline yang relevan karena proyek ini adalah pengembangan fitur Node.js/Express baru, bukan migrasi framework.
- Pola repository yang diterapkan: Zod untuk validasi, parameterized SQL, middleware autentikasi/role, service untuk aturan bisnis, dan tes endpoint dengan Vitest/Supertest.

## Langkah Implementasi

### Langkah 1: [Cross-cutting] Normalisasi dan validasi kontrak pengajuan

- **Requirements**: REQ-001, REQ-002, REQ-005, REQ-007.
- **Design inputs**: skema `PengajuanInput`, `Pengajuan`, dan `VerifikasiInput` pada OpenAPI; tabel `pengajuan` serta `detail_pengajuan` pada schema.
- **Description**: Tambahkan Zod schema untuk payload pembuatan dan verifikasi, serta schema query/filter daftar. Pastikan tanggal berformat `YYYY-MM-DD`, item minimal satu, `id_bahan` unik, jumlah diminta/disetujui valid, status enum memakai nilai internal database, dan detail tidak kosong saat verifikasi.

### Langkah 2: Implementasi akses pengajuan Dosen/Asisten

- **Requirements**: REQ-001, REQ-002, REQ-004, REQ-007, REQ-008.
- **Design inputs**: endpoint `/pengajuan`, `/pengajuan/{id_pengajuan}`, dan `/pengajuan/{id_pengajuan}/batal` pada OpenAPI; aturan BR-01 dan BR-02.
- **Description**: Implementasikan daftar milik Dosen/Asisten, detail milik pengaju atau Laboran, pembuatan multi-item, dan pembatalan. Pembuatan menetapkan `tanggal_pengajuan` dari tanggal sistem, memeriksa H-3, memvalidasi bahan aktif, membuat header dan detail atomik, serta mengembalikan bentuk `Pengajuan`. Pembatalan hanya mengizinkan pemilik dan status `diajukan`.

### Langkah 3: Implementasi verifikasi Laboran

- **Requirements**: REQ-003, REQ-005, REQ-006, REQ-009.
- **Design inputs**: endpoint `/pengajuan/{id_pengajuan}/verifikasi` pada OpenAPI; enum dan constraint pada schema; aturan BR-03.
- **Description**: Implementasikan verifikasi sebagai transaksi. Verifikasi hanya berstatus `diajukan`, hanya oleh role Laboran, dan mengunci baris pengajuan/detail saat diproses. Validasi bahwa detail cocok persis dengan detail pengajuan, jumlah disetujui tidak melebihi jumlah diminta, tidak melebihi stok tersedia, keterangan wajib untuk sebagian/ditolak, dan hubungan status-detail konsisten.

### Langkah 4: Penentuan status verifikasi dan pembaruan data

- **Requirements**: REQ-003, REQ-006, REQ-009.
- **Design inputs**: status verifikasi dan keterangan pada OpenAPI serta enum `pengajuan/detail_pengajuan`.
- **Description**: Terapkan tiga hasil: `disetujui` bila seluruh jumlah disetujui sama dengan diminta; `disetujui_sebagian` bila sedikitnya satu jumlah kurang dari diminta; `ditolak` bila seluruh jumlah disetujui adalah nol. Isi `id_verifikator` dari pengguna login dan perbarui setiap `jumlah_disetujui`. Tolak permintaan yang mengubah status pengajuan yang sudah diproses dengan 409.

### Langkah 5: [Cross-cutting] Pemetaan role, ownership, dan respons

- **Requirements**: REQ-002, REQ-003, REQ-004, REQ-005.
- **Design inputs**: role endpoint dan respons OpenAPI; middleware `authenticate`/`authorizeRoles`.
- **Description**: Mount route pengajuan pada `backend/src/app.js`, terapkan middleware JWT/role, dan cek ownership Dosen/Asisten pada detail/pembatalan. Pastikan 401, 403, 404, 409, dan 422 dipetakan ke format error yang konsisten serta informasi sensitif tidak bocor.

## Struktur yang Ditargetkan

```text
backend/src/
  controllers/pengajuanController.js
  routes/pengajuanRoutes.js
  services/pengajuanService.js
  app.js
backend/tests/
  pengajuan.test.js
backend/checkpoints/
  spec-to-plan.yaml
  plan-to-tasks.yaml
backend/implementation-plan-pengajuan-verifikasi.md
```

Tidak ada file migration baru yang direncanakan untuk fitur inti karena skema saat ini sudah memiliki seluruh tabel, status, dan constraint yang dibutuhkan.

## Strategi Pengujian

- **appType**: API-only REST.
- **Critical user journeys**:
  1. Dosen/Asisten membuat pengajuan multi-item paling lambat H-3.
  2. Pemilik melihat daftar/detail; Laboran melihat semua pengajuan.
  3. Pemilik membatalkan hanya pengajuan berstatus `diajukan`.
  4. Laboran memverifikasi penuh, sebagian, atau ditolak sesuai stok dan aturan keterangan.
  5. Permintaan verifikasi bersamaan tidak menghasilkan hasil ganda atau persetujuan melebihi stok.
- **primaryValidationStack**: Vitest + Supertest; mock pool untuk contract test dan MySQL test untuk transaction/locking bila tersedia.
- **fallbackMatrix**:
  - `infra-tier`: MySQL test lokal → mock pool Vitest.
  - `browser-tier`: tidak ada browser untuk rencana backend ini → verifikasi integrasi frontend menunggu kontrak API.
- **Environment requirements**: Node.js, npm, MySQL/MariaDB untuk uji integrasi, serta environment test untuk JWT.
- **knownGaps**: mock pool tidak membuktikan locking/transaction MySQL secara fisik; pengujian integrasi MySQL diperlukan untuk gap tersebut.
- **Test data strategy**: isolasi melalui data pengguna, bahan, dan pengajuan per test; reset fixture; jangan memakai kredensial produksi.
- **Acceptance criteria**: seluruh tes lulus, HTTP status dan body cocok OpenAPI, role/ownership diterapkan, H-3 dan status dibatasi, stok tersedia tidak dilewati, serta transaksi roll back bila penulisan gagal.
- **Validation review expectations**: peninjau memastikan setiap endpoint memiliki role dan validasi yang tepat, tidak ada status/keterangan yang tidak konsisten, dan query detail tidak membocorkan pengajuan milik pengguna lain.

## Tahapan dan Task

### Fase 1: Fondasi dan kontrak pengajuan

- [ ] T001 [Cross-cutting] [Plan:1.1] Tambahkan Zod schema untuk `PengajuanInput`, query daftar, dan `VerifikasiInput` beserta validator detail di `backend/src/controllers/pengajuanController.js`.
- [ ] T002 [Cross-cutting] [Plan:1.1] Definisikan helper pemetaan pengajuan, detail, pengaju, dan verifikator ke bentuk OpenAPI di `backend/src/services/pengajuanService.js`.
- [ ] T003 [Cross-cutting] [Plan:5.1] Tambahkan route pengajuan dan mount pada `backend/src/app.js` memakai `authenticate` serta role Laboran/Dosen/Asisten yang sesuai di `backend/src/routes/pengajuanRoutes.js`.

### Fase 2: Pengajuan Dosen/Asisten

- [ ] T004 [US1] [Plan:2.1] Implementasikan query daftar berfilter status/tanggal/pagination dan pembatasan hasil milik Dosen/Asisten di `backend/src/services/pengajuanService.js`.
- [ ] T005 [P] [US1] [Plan:2.1] Implementasikan endpoint GET daftar dan detail beserta ownership check di `backend/src/controllers/pengajuanController.js` dan `backend/src/routes/pengajuanRoutes.js`.
- [ ] T006 [US1] [Plan:2.1] Implementasikan pembuatan pengajuan multi-item dalam transaksi: validasi H-3, bahan aktif, detail unik, insert header/detail, dan roll back bila gagal di `backend/src/services/pengajuanService.js`.
- [ ] T007 [P] [US1] [Plan:2.1] Implementasikan controller POST `/pengajuan` dan validasi role Dosen/Asisten di `backend/src/controllers/pengajuanController.js`.

### Fase 3: Pembatalan pengajuan

- [ ] T008 [US2] [Plan:2.1,5.1] Implementasikan pembatalan atomik yang membatasi pemilik dan status `diajukan`, dengan 403/409/404 yang konsisten di `backend/src/services/pengajuanService.js`.
- [ ] T009 [P] [US2] [Plan:2.1,5.1] Tambahkan endpoint POST `/pengajuan/{id_pengajuan}/batal` di `backend/src/routes/pengajuanRoutes.js` dan `backend/src/controllers/pengajuanController.js`.

### Fase 4: Verifikasi Laboran

- [x] T010 [US3] [Plan:3.1,5.1] Implementasikan penguncian dan validasi status `diajukan`, peran Laboran, kepemilikan detail, serta daftar item verifikasi yang lengkap di `backend/src/services/pengajuanService.js`.
- [x] T011 [US3] [Plan:3.1] Implementasikan validasi stok tersedia per bahan tanpa menghitung batch kedaluwarsa di `backend/src/services/pengajuanService.js`.
- [x] T012 [US3] [Plan:3.1,4.1] Terapkan aturan jumlah disetujui, keterangan wajib, dan penentuan status penuh/sebagian/ditolak dalam transaksi di `backend/src/services/pengajuanService.js`.
- [x] T013 [US3] [Plan:4.1] Perbarui `jumlah_disetujui`, `status`, `keterangan`, dan `id_verifikator` pada header/detail; rollback bila ada penulisan gagal di `backend/src/services/pengajuanService.js`.
- [x] T014 [P] [US3] [Plan:5.1] Tambahkan endpoint POST `/pengajuan/{id_pengajuan}/verifikasi` di `backend/src/routes/pengajuanRoutes.js` dan `backend/src/controllers/pengajuanController.js`.

### Fase 5: Pengujian perilaku

- [ ] T015 [P] [US1] [Plan:1.1,2.1] Tambahkan tes pembuatan pengajuan untuk role, H-3, item ganda, bahan tidak aktif, dan rollback transaksi di `backend/tests/pengajuan.test.js`.
- [ ] T016 [P] [US1] [Plan:2.1,5.1] Tambahkan tes daftar/detail/ownership untuk Dosen/Asisten dan akses Laboran di `backend/tests/pengajuan.test.js`.
- [ ] T017 [P] [US2] [Plan:2.1,5.1] Tambahkan tes pembatalan pemilik, status bukan `diajukan`, role salah, dan respons 409/403 di `backend/tests/pengajuan.test.js`.
- [x] T018 [P] [US3] [Plan:3.1,4.1] Tambahkan tes verifikasi penuh, sebagian, dan ditolak beserta keterangan wajib di `backend/tests/pengajuan.test.js`.
- [x] T019 [P] [US3] [Plan:3.1,5.1] Tambahkan tes stok tidak cukup, detail tidak cocok, status sudah diproses, dan rollback transaksi di `backend/tests/pengajuan.test.js`.

### Fase 6: Polish lintas fitur

- [x] T020 [Cross-cutting] [Plan:5.1] Samakan nama field, enum, pagination, dan format respons dengan `docs/api/openapi.yaml`.
- [ ] T021 [Cross-cutting] [Plan:1.1,2.1,3.1,4.1,5.1] Jalankan `npm test` dari `backend/` dan perbaiki kegagalan kontrak/role/transaksi.
- [ ] T022 [Cross-cutting] [Plan:3.1] Jika MySQL test tersedia, jalankan uji integrasi verifikasi bersamaan untuk memastikan tidak ada persetujuan melebihi stok atau verifikasi ganda.

## Pemetaan Requirement

| REQ ID | Deskripsi | Plan Items | Bukti Implementasi |
|--------|-------------|------------|---------------------|
| REQ-001 | Pengajuan multi-item oleh Dosen/Asisten | 1.1, 2.1 | `pengajuanController.js`, `pengajuanService.js`, `pengajuan.test.js` |
| REQ-002 | Status dan riwayat pengajuan dapat dilacak | 1.1, 2.1, 5.1 | `pengajuanService.js`, endpoint `/pengajuan`, `pengajuan.test.js` |
| REQ-003 | Laboran memverifikasi menjadi penuh/sebagian/ditolak | 3.1, 4.1, 5.1 | `pengajuanService.js`, endpoint verifikasi, `pengajuan.test.js` |
| REQ-004 | Pemilik membatalkan hanya saat Diajukan | 2.1, 5.1 | endpoint `/batal`, `pengajuanService.js`, `pengajuan.test.js` |
| REQ-005 | Akses dibatasi sesuai peran dan autentikasi | 1.1, 3.1, 5.1 | `pengajuanRoutes.js`, middleware autentikasi/role, `pengajuan.test.js` |
| REQ-006 | Jumlah disetujui tidak melebihi stok dan data konsisten | 3.1, 4.1 | validasi stok/verifikasi dalam `pengajuanService.js`, tes integritas |
| REQ-007 | Pengajuan dibuat paling lambat H-3 | 1.1, 2.1 | validasi tanggal di controller/service dan `pengajuan.test.js` |
| REQ-008 | Pembatalan hanya status Diajukan | 2.1 | logika pembatalan dan tes status |
| REQ-009 | Keterangan wajib untuk sebagian atau ditolak | 1.1, 3.1, 4.1 | validasi Zod/service dan `pengajuan.test.js` |

