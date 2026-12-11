# Implementation Plan: Penyerahan FEFO, Mutasi, dan Konkurensi

**Tanggal**: 2026-12-11 | **Spesifikasi**: `docs/perencanaan/PRD_LogistikLab.md`, `docs/api/openapi.yaml`, `backend/README.md`, `backend/database/migrations/schema.sql`

## Ringkasan

Implementasikan tahap 6 backend untuk pratinjau alokasi FEFO dan konfirmasi penyerahan multi-item. Seluruh perhitungan, penguncian batch, pengurangan stok, pembuatan penyerahan/detail, pencatatan mutasi keluar, dan perubahan status pengajuan harus berhasil atau gagal bersama dalam satu transaksi MySQL. Rencana ini juga mencakup tes dua penyerahan bersamaan, satu penyerahan hanya satu kali, stok tidak cukup, batch kedaluwarsa, rollback, role, dan kepemilikan akses.

## Konteks Teknis

- **Bahasa/Runtime**: JavaScript ES modules, Node.js LTS.
- **Dependensi**: Express 5, mysql2/promise, Zod, JWT, Vitest, dan Supertest.
- **Lapisan**: routes -> controllers -> services; service memegang transaksi dan aturan bisnis.
- **Database**: MySQL/MariaDB/InnoDB, tabel `pengajuan`, `detail_pengajuan`, `batch_bahan`, `penyerahan`, `detail_penyerahan`, dan `mutasi_stok`.
- **API**:
  - `GET /api/v1/pengajuan/{id_pengajuan}/rencana-penyerahan`
  - `POST /api/v1/pengajuan/{id_pengajuan}/penyerahan`
  - `GET /api/v1/penyerahan/{id_penyerahan}`
- **Konkurensi**: `SELECT ... FOR UPDATE` pada header pengajuan dan batch bahan yang terlibat; urutan penguncian deterministik untuk mengurangi deadlock.
- **FEFO**: batch kedaluwarsa dilewati; pilih batch valid dengan tanggal kedaluwarsa paling awal, batch tanpa tanggal kedaluwarsa setelah batch bertanggal, lalu `id_batch` sebagai tie-breaker.
- **Transaksi**: satu commit untuk semua penulisan; satu rollback untuk kegagalan apa pun, termasuk stok tidak cukup atau status sudah diproses.
- **Mutation source**: nilai sumber mutasi pada kontrak OpenAPI adalah `batch_baru`, `penyerahan`, `pengembalian`, `penyesuaian`; migration akan mengubah sumber legacy `stok_masuk` menjadi `batch_baru` dan `kelola_stok` menjadi `penyesuaian`.

## Pemeriksaan Prinsip

- **Kontrak API**: lulus terhadap endpoint, role, response success/error, dan schema penyerahan pada OpenAPI.
- **Lapisan aplikasi**: lulus. Controller hanya validasi HTTP/role; service mengelola FEFO dan transaksi; query database terparameter.
- **Integritas data**: lulus. Pengurangan batch, detail penyerahan, mutasi, dan status pengajuan ditulis dalam satu transaksi. `stok_sisa` tidak boleh negatif.
- **Konkurensi**: lulus sebagai target implementasi. Header pengajuan dan batch dikunci; dua permintaan bersamaan menghasilkan satu sukses dan satu `409`, bukan stok negatif atau penyerahan ganda.
- **Keamanan**: lulus. Route menggunakan JWT dan role Laboran; endpoint detail membatasi pemilik Dosen/Asisten dan hanya mengizinkan Laboran atau pemilik pengajuan.
- **Konstitusi repository**: tidak ada `constitution.md` atau project topology. Prinsip di atas berasal dari README, PRD, OpenAPI, dan schema.

## Pedoman yang Diterapkan

- Pola Node.js/Express repository: Zod untuk payload/query bila ada, mysql2 pool/connection, parameterized SQL, middleware authenticate/authorizeRoles, serta Vitest/Supertest.
- Integritas database: InnoDB transaction, conditional update, row-level locking, dan rollback eksplisit.
- Tidak ada guideline migrasi framework yang relevan; ini adalah pengembangan fitur backend baru pada stack yang telah disepakati.

## Langkah Implementasi

### Langkah 1: [Cross-cutting] Normalisasi kontrak penyerahan dan enum mutasi

- **Requirements**: REQ-FR-05, REQ-NFR-03, REQ-NFR-07, REQ-BR-05, REQ-BR-06.
- **Design inputs**: endpoint penyerahan dan schema `RencanaPenyerahan`/`Penyerahan` pada OpenAPI; tabel penyerahan/detail/mutasi pada schema.
- **Description**: Pastikan nama route, method, response, enum status, dan format decimal cocok OpenAPI. Buat migration MySQL yang menyelaraskan enum `mutasi_stok.sumber` dengan OpenAPI, termasuk memetakan sumber lama `stok_masuk` ke `batch_baru` dan `kelola_stok` ke `penyesuaian`, lalu perbarui data seeder dan pencatatan batch masuk. Jangan mengubah endpoint frontend tanpa memperbarui OpenAPI.

### Langkah 2: [Cross-cutting] Implementasi layanan FEFO read-only dan mapper response

- **Requirements**: REQ-FR-05, REQ-BR-05.
- **Design inputs**: `RencanaPenyerahan` pada OpenAPI; tabel `detail_pengajuan` dan `batch_bahan`.
- **Description**: Buat fungsi pratinjau yang memvalidasi pengajuan berstatus `disetujui` atau `disetujui_sebagian`, memakai jumlah `jumlah_disetujui`, melewati batch kedaluwarsa, mengurutkan FEFO, menghitung alokasi, dan mengembalikan bentuk response tanpa mengubah stok. Stok cukup harus menghasilkan alokasi penuh; stok kurang menghasilkan `409` dengan tidak ada perubahan.

### Langkah 3: [Cross-cutting] Implementasi transaksi konfirmasi penyerahan

- **Requirements**: REQ-FR-05, REQ-NFR-03, REQ-NFR-07, REQ-BR-04, REQ-BR-05, REQ-BR-06.
- **Design inputs**: deskripsi operasi POST pada OpenAPI; tabel penyerahan/detail/mutasi; pola transaksi pada service pengajuan/batch.
- **Description**: Kunci pengajuan dan semua batch kandidat yang terlibat secara deterministik, hitung ulang FEFO di dalam transaksi, tolak status atau stok yang tidak valid, kurangi `stok_sisa`, insert header/detail, insert satu mutasi keluar per alokasi, lalu ubah status menjadi `diserahkan`. Commit hanya setelah seluruh penulisan berhasil.

### Langkah 4: [Cross-cutting] Implementasi endpoint detail penyerahan

- **Requirements**: REQ-FR-05, REQ-NFR-07.
- **Design inputs**: endpoint `GET /penyerahan/{id_penyerahan}` dan schema `Penyerahan`.
- **Description**: Tambahkan akses Laboran untuk seluruh penyerahan dan Dosen/Asisten hanya untuk penyerahan milik pengajuannya. Response memuat petugas, waktu, dan detail batch/jumlah yang diserahkan.

### Langkah 5: [Cross-cutting] Penguncian konkurensi dan pencegahan penyerahan ganda

- **Requirements**: REQ-NFR-03, REQ-BR-04, REQ-BR-06.
- **Design inputs**: README bagian aturan bisnis; pola `FOR UPDATE` pada pengajuan dan verifikasi.
- **Description**: Kunci header pengajuan dengan `FOR UPDATE` sebelum status dan status akhir dicek ulang dalam transaksi. Gunakan urutan batch yang konsisten pada pratinjau dan konfirmasi. Pastikan permintaan kedua yang menunggu lock mendapat `409` dan tidak membuat penyerahan kedua atau mutasi tambahan.

- **Status**: Implemented. Penguncian header/batch, pembaruan status kondisional, dan constraint unik `penyerahan.id_pengajuan` telah diterapkan.

### Langkah 6: [Cross-cutting] Pengujian unit/contract dan uji transaksi MySQL

- **Requirements**: REQ-FR-05, REQ-NFR-03, REQ-NFR-07, REQ-BR-04, REQ-BR-05, REQ-BR-06.
- **Design inputs**: stack Vitest/Supertest pada README; pola test pool mock pada `backend/tests/pengajuan.test.js` dan `backend/tests/batch.test.js`.
- **Description**: Tambahkan tes role/route/response/rollback serta uji MySQL integrasi yang benar-benar menguji row lock. Uji paling sedikit dua permintaan bersamaan terhadap satu pengajuan dengan stok yang hanya cukup untuk satu, serta alokasi FEFO dari batch kedaluwarsa/paling awal/paling akhir.

## Struktur yang Ditargetkan

```text
backend/src/
  controllers/pengajuanController.js
  routes/pengajuanRoutes.js
  services/pengajuanService.js
  controllers/penyerahanController.js (baru)
  routes/penyerahanRoutes.js (baru)
  services/penyerahanService.js (baru)
backend/database/migrations/
  003_mutasi_source_openapi_alignment.sql (baru)
backend/tests/
  penyerahan.test.js (baru)
  pengajuan.test.js
backend/checkpoints/
  penyerahan-fefo-spec-to-plan.yaml
  penyerahan-fefo-plan-to-tasks.yaml
backend/implementation-plan-penyerahan-fefo.md
```

## Strategi Pengujian

- **appType**: API-only REST.
- **Critical user journeys**:
  1. Laboran mendapat rencana FEFO untuk pengajuan yang disetujui tanpa mengubah stok.
  2. Laboran mengonfirmasi penyerahan dan menerima penyerahan/detail/mutasi atomik.
  3. Dua konfirmasi bersamaan hanya menghasilkan satu penyerahan atau satu sukses/satu `409`.
  4. Batch kedaluwarsa dilewati dan alokasi melintasi beberapa batch secara FEFO.
  5. Stok tidak cukup menghasilkan `409` dan tidak ada insert/update.
- **Unit/contract**: Vitest + Supertest untuk 401/403/404/409/201/200 dan bentuk response.
- **Concurrency integration**: MySQL test menggunakan dua koneksi/Promise.all dan fixture terisolasi. Verifikasi satu header `diserahkan`, satu `penyerahan`, jumlah mutasi yang tepat, dan total `stok_sisa` berkurang tepat sekali.
- **Lock verification**: pengujian konkuren tidak cukup lewat mock pool; satu kasus mesti dijalankan pada MySQL.
- **Test data**: reset fixture, buat satu pengajuan disetujui/sebagian, satu batch kedaluwarsa, satu batch hampir kedaluwarsa, satu batch aman, dan kredensial Laboran test.
- **Rollback verification**: secara khusus masukkan kegagalan sintetik pada insert detail/mutasi/status dan pastikan semua perubahan dibatalkan.
- **Acceptance criteria**: FEFO benar; expired tidak dipakai; stok tidak negatif; satu transaksi commit/rollback; role/ownership benar; dua permintaan bersamaan aman; mutasi menyelesaikan jumlah yang sama dengan detail penyerahan.

## Tahapan dan Task

### Fase 1: Fondasi kontrak dan skema

- [x] T001 [Cross-cutting] [Plan:1.1] Tambahkan migration `backend/database/migrations/003_mutasi_source_openapi_alignment.sql` untuk mengubah sumber legacy `stok_masuk` menjadi `batch_baru` dan `kelola_stok` menjadi `penyesuaian`, tanpa mengubah sumber penyerahan/pengembalian.
- [x] T002 [Cross-cutting] [Plan:1.1] Perbarui pencatatan batch baru di `backend/src/services/batchService.js` dari sumber `stok_masuk` menjadi `batch_baru`.
- [x] T003 [Cross-cutting] [Plan:1.1] Tambahkan/helper normalisasi decimal, tanggal, petugas, dan detail penyerahan agar bentuk response mengikuti `docs/api/openapi.yaml` di `backend/src/services/penyerahanService.js`.

### Fase 2: Pratinjau FEFO

- [x] T004 [US1] [Plan:2.1] Tambahkan route GET `/:id_pengajuan/rencana-penyerahan` dengan auth dan role Laboran di `backend/src/routes/pengajuanRoutes.js`.
- [x] T005 [US1] [Plan:2.1] Implementasikan controller pratinjau pada `backend/src/controllers/pengajuanController.js` atau controller penyerahan baru yang terpisah.
- [x] T006 [US1] [Plan:2.1] Implementasikan pengambilan pengajuan/detail dalam `backend/src/services/penyerahanService.js`; tolak status selain `disetujui`/`disetujui_sebagian` dengan `409`.
- [x] T007 [US1] [Plan:2.1] Implementasikan pemilihan FEFO yang melewati batch kedaluwarsa dan mengurutkan tanggal kedaluwarsa/`id_batch` deterministik.
- [x] T008 [US1] [Plan:2.1] Kembalikan `RencanaPenyerahan` lengkap tanpa melakukan UPDATE/INSERT dan kembalikan `409` bila stok tidak cukup.

### Fase 3: Konfirmasi penyerahan atomik

- [x] T009 [US2] [Plan:3.1,5.1] Tambahkan route POST `/:id_pengajuan/penyerahan` dengan auth dan role Laboran di `backend/src/routes/pengajuanRoutes.js`.
- [x] T010 [US2] [Plan:3.1] Implementasikan transaksi konfirmasi dengan `beginTransaction`, lock pengajuan `FOR UPDATE`, dan validasi status serta kepemilikan data.
- [x] T011 [US2] [Plan:3.1,5.1] Kunci batch kandidat secara deterministik dengan `SELECT ... FOR UPDATE`, hitung ulang stok, dan tolak jika stok tidak lagi cukup dengan `409`.
- [x] T012 [US2] [Plan:3.1] Implementasikan alokasi FEFO ulang di dalam transaksi tanpa menggunakan data pratinjau yang dapat kedaluwarsa.
- [x] T013 [US2] [Plan:3.1] Kurangi `stok_sisa` tiap batch dengan update/constraint mencegah nilai negatif dan insert `penyerahan`/`detail_penyerahan`.
- [x] T014 [US2] [Plan:3.1] Insert satu `mutasi_stok` keluar untuk tiap alokasi batch dengan sumber `penyerahan`, petugas, dan jumlah yang tepat.
- [x] T015 [US2] [Plan:3.1,5.1] Perbarui pengajuan menjadi `diserahkan` secara conditional dan commit hanya setelah semua penulisan berhasil.
- [x] T016 [US2] [Plan:3.1] Implementasikan rollback pada semua error dan rilis connection pada `finally`.

### Fase 4: Detail penyerahan dan akses

- [x] T017 [US3] [Plan:4.1] Tambahkan route GET `/penyerahan/:id_penyerahan` dengan middleware auth/role di `backend/src/routes/penyerahanRoutes.js`.
- [x] T018 [US3] [Plan:4.1] Implementasikan query header/detail penyerahan dan pemetaan schema `Penyerahan`.
- [x] T019 [US3] [Plan:4.1] Terapkan akses Laboran untuk semua data dan Dosen/Asisten hanya untuk pemilik pengajuan; kembalikan `403` bila tidak berhak.
- [x] T020 [Cross-cutting] [Plan:4.1] Mount route penyerahan pada `backend/src/app.js` dan pastikan `404/401/403` konsisten dengan handler global.

### Fase 5: Pengujian perilaku dan kontrak

- [x] T021 [P] [US1] [Plan:2.1,6.1] Tambahkan tes pratinjau FEFO, batch kedaluwarsa, batch tanpa kedaluwarsa, status invalid, stok kurang, dan no-write di `backend/tests/penyerahan.test.js`.
- [x] T022 [P] [US2] [Plan:3.1,6.1] Tambahkan tes kontrak konfirmasi 201/409/404/401/403 dan kesesuaian schema response di `backend/tests/penyerahan.test.js`.
- [x] T023 [P] [US2] [Plan:3.1,6.1] Tambahkan tes rollback sintetik untuk kegagalan insert detail, mutasi, atau update status di `backend/tests/penyerahan.test.js`.
- [x] T024 [P] [US3] [Plan:4.1,6.1] Tambahkan tes detail role, owner, dan penyerahan tidak ditemukan di `backend/tests/penyerahan.test.js`.

### Fase 6: Pengujian konkurensi dan validasi akhir

- [x] T025 [US2] [Plan:5.1,6.1] Buat fixture MySQL integrasi untuk satu pengajuan dan stok terbatas yang cukup hanya untuk satu penyerahan.
- [x] T026 [US2] [Plan:5.1,6.1] Jalankan dua POST penyerahan bersamaan melalui dua koneksi dan pastikan tepat satu `201`, satu `409`, serta tidak ada penyerahan/mutasi ganda.
- [x] T027 [US2] [Plan:3.1,5.1,6.1] Pastikan alokasi multi-batch mengurangi stok persis sesuai detail dan mutasi keluar berjumlah sama dengan jumlah diserahkan.
- [x] T028 [US2] [Plan:5.1,6.1] Jalankan uji rollback dengan database test untuk kegagalan pada salah satu tahap penulisan dan verifikasi semua tabel kembali ke keadaan semula.
- [x] T029 [Cross-cutting] [Plan:1.1,2.1,3.1,4.1,5.1,6.1] Jalankan `npm test` dari `backend/` dan catat hasil unit/contract serta MySQL integrasi.

## Pemetaan Requirement

| REQ ID | Deskripsi | Plan Items | Bukti Implementasi |
|--------|-------------|------------|---------------------|
| REQ-FR-05 | Penyerahan multi-item FEFO dengan pemotongan otomatis | 1.1, 2.1, 3.1, 4.1, 6.1 | `penyerahanService.js`, route/controller penyerahan, `penyerahan.test.js` |
| REQ-NFR-03 | Stok tidak negatif dan perubahan stok tercatat | 1.1, 3.1, 5.1, 6.1 | transaksi, locking, mutasi, constraint, concurrency test |
| REQ-NFR-07 | Penyerahan mencatat pengguna, waktu, dan jumlah | 1.1, 3.1, 4.1 | tabel `penyerahan`/`mutasi_stok`, response detail, test |
| REQ-NFR-04 | Penyerahan multi-item dapat dikonfirmasi dalam alur praktis | 2.1, 3.1 | endpoint konfirmasi tanpa body dan rencana pratinjau |
| REQ-BR-04 | Penyerahan hanya untuk status disetujui/sebagian | 2.1, 3.1, 5.1 | validasi transaksi dan tes status |
| REQ-BR-05 | Pemotongan memakai FEFO dan melewati kedaluwarsa | 1.1, 2.1, 3.1, 6.1 | query FEFO, transaksi alokasi ulang, tes batch |
| REQ-BR-06 | Stok tidak boleh negatif | 1.1, 3.1, 5.1, 6.1 | update defensif, lock, constraint, concurrency test |

