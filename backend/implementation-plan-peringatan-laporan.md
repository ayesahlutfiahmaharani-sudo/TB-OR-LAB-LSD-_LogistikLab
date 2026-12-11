# Implementation Plan: Peringatan Stok Minimum dan Laporan Mutasi Per Semester

**Tanggal**: 2026-12-11 | **Spesifikasi**: `backend/README.md`, `docs/perencanaan/PRD_LogistikLab.md`, `docs/perencanaan/KONTEKS-PROJECT.md`, `docs/api/openapi.yaml`, `backend/database/migrations/schema.sql`

## Ringkasan

Implementasikan tahap 7 backend untuk menampilkan peringatan stok minimum dan menyajikan laporan mutasi per semester. Rencana mencakup endpoint:

- `GET /api/v1/peringatan/stok-menipis`
- `GET /api/v1/mutasi`
- `GET /api/v1/laporan/mutasi?tahun_ajaran=YYYY/YYYY&semester=ganjil|genap`

Ekspor PDF/Excel (FR-11) tetap di luar tahap ini karena masuk Must/Should/Could: `FR-11` berstatus Could. Tidak ada perubahan skema yang diperkirakan; seluruh data berasal dari `bahan`, `batch_bahan`, dan `mutasi_stok`.

## Konteks Teknis

- **Bahasa/Runtime**: JavaScript ES modules, Node.js LTS.
- **Dependensi**: Express 5, mysql2/promise, Zod, JWT, Vitest, dan Supertest.
- **Lapisan**: routes -> controllers -> services; aturan kueri dan perhitungan tetap berada di service.
- **Database**: MySQL/MariaDB/InnoDB, tabel `bahan`, `batch_bahan`, dan `mutasi_stok`.
- **API**: base `/api/v1`, respons `{ status, data, meta? }`, autentikasi Bearer, role dari middleware.
- **Stok tersedia**: jumlah `stok_sisa` pada batch yang belum kedaluwarsa; batch kedaluwarsa tidak dihitung.
- **Periode semester**:
  - Ganjil: 1 Agustus tahun pertama s.d. 31 Januari tahun kedua.
  - Genap: 1 Februari s.d. 31 Juli tahun kedua.
- **Format laporan**: `stok_awal + total_masuk - total_keluar = stok_akhir`.

## Pemeriksaan Prinsip

- **Kontrak API**: lulus. Method, path, role, parameter, response, dan status HTTP mengikuti OpenAPI.
- **Lapisan aplikasi**: lulus. Route/controller menangani HTTP dan validasi; service memegang perhitungan stok/periode.
- **Peran**: `kepala_lab` dan `laboran` dapat melihat peringatan; log mutasi dapat dilihat `laboran` dan `kepala_lab`; laporan semester hanya `kepala_lab`.
- **Integritas data**: lulus. Laporan dihitung dari mutasi yang sudah tercatat, tidak mengubah stok atau batch.
- **Akurasi waktu**: semua perhitungan memakai tanggal lokal MySQL/API dan batas semester inklusif.
- **Konstitusi repository**: tidak ada `constitution.md` atau project topology. Prinsip berasal dari README, PRD, OpenAPI, konteks project, dan schema.

## Pedoman yang Diterapkan

- `guidelines` diperiksa; tidak ada guideline teknologi/migrasi yang cocok karena ini pengembangan fitur Node.js/Express pada stack yang telah disepakati.
- Pola repository yang diterapkan: Zod untuk query/filter, mysql2 parameterized query, middleware `authenticate`/`authorizeRoles`, route/controller/service terpisah, dan Vitest/Supertest.
- Kueri baca tidak menulis data; setiap agregasi mutasi harus memakai periode dan filter yang ditentukan secara eksplisit.

## Langkah Implementasi

### Langkah 1: [Cross-cutting] Normalisasi kontrak peringatan dan laporan

- **Requirements**: REQ-FR-06, REQ-FR-08, REQ-BR-09, REQ-NFR-03.
- **Design inputs**: endpoint dan schema `StokMenipis`, `Mutasi`, `LaporanMutasi` pada OpenAPI; tabel `bahan`, `batch_bahan`, `mutasi_stok` pada schema.
- **Description**: Pastikan nama route, method, query, role, numeric format, status 400/401/403/200, dan pagination sama dengan OpenAPI. Tambahkan Zod schema untuk filter mutasi dan parameter laporan. Jangan menambah export PDF/XLSX pada fase ini.

### Langkah 2: [Cross-cutting] Implementasi peringatan stok minimum

- **Requirements**: REQ-FR-06, REQ-BR-09, REQ-NFR-03.
- **Design inputs**: `GET /peringatan/stok-menipis`, schema `StokMenipis`, serta definisi `stok_tersedia` pada README/OpenAPI.
- **Description**: Query hanya bahan `status_aktif`, jumlahkan `stok_sisa` dari batch dengan `tanggal_kedaluwarsa IS NULL` atau `tanggal_kedaluwarsa > CURDATE()`, lalu sertakan bahan dengan hasil `stok_tersedia <= batas_minimum`. Format `id_bahan`, `nama_bahan`, `satuan`, `stok_tersedia`, dan `batas_minimum` sebagai desimal.

### Langkah 3: [Cross-cutting] Implementasi log mutasi paginated

- **Requirements**: REQ-FR-08, REQ-NFR-07.
- **Design inputs**: `GET /mutasi`, schema `Mutasi`, enum `jenis_mutasi/sumber`, dan tabel `mutasi_stok`.
- **Description**: Tambahkan daftar mutasi dengan filter `id_bahan`, `id_batch`, `jenis_mutasi`, `sumber`, `tanggal_dari`, `tanggal_sampai`, `page`, dan `limit`. Join batch, bahan, dan pengguna; urutkan berdasarkan waktu mutasi terbaru; gunakan pagination maksimum 100; petakan `pengguna` sebagai objek ringkas.

### Langkah 4: [Cross-cutting] Implementasi perhitungan laporan semester

- **Requirements**: REQ-FR-08, REQ-NFR-03.
- **Design inputs**: `GET /laporan/mutasi`, schema `LaporanMutasi`, serta aturan periode dari `KONTEKS-PROJECT.md`.
- **Description**: Validasi `tahun_ajaran` pola `YYYY/YYYY` dan pastikan tahun kedua adalah tahun pertama ditambah satu. Validasi `semester=ganjil|genap`. Untuk ganjil gunakan tanggal mulai 1 Agustus tahun pertama dan selesai 31 Januari tahun kedua; untuk genap gunakan 1 Februari sampai 31 Juli tahun kedua. Hitung mutasi sebelum tanggal mulai sebagai `stok_awal`, agregasi masuk/keluar dalam periode, rincian masuk menurut `batch_baru/pengembalian/penyesuaian`, rincian keluar menurut `penyerahan/penyesuaian`, lalu hitung `stok_akhir`.

### Langkah 5: [Cross-cutting] Pemetaan role, controller, route, dan respons

- **Requirements**: REQ-FR-06, REQ-FR-08.
- **Design inputs**: role pada OpenAPI dan middleware `authenticate`/`authorizeRoles`.
- **Description**: Tambahkan service/controller/routes baru untuk peringatan dan laporan, serta mount pada `backend/src/app.js`. Batasi peringatan ke `kepala_lab/laboran`, mutasi ke `laboran/kepala_lab`, dan laporan ke `kepala_lab`. Pertahankan format respons dan pemetaan 400/401/403/200 yang konsisten.

### Langkah 6: [Cross-cutting] Pengujian kontrak, perhitungan, dan integritas data

- **Requirements**: REQ-FR-06, REQ-FR-08, REQ-BR-09, REQ-NFR-03, REQ-NFR-07.
- **Design inputs**: stack Vitest/Supertest README dan pola tes repository saat ini.
- **Description**: Tambahkan contract test untuk role dan HTTP status, tes query/filter/pagination mutasi, tes stok kedaluwarsa/dalam batas/di atas batas, serta tes periode ganjil/genap. Gunakan fixture terisolasi dan pastikan setiap expected masuk/keluar menghasilkan stok awal dan stok akhir yang konsisten.

## Struktur yang Ditargetkan

```text
backend/src/
  controllers/peringatanController.js (baru)
  controllers/laporanController.js (baru)
  routes/peringatanRoutes.js (baru)
  routes/laporanRoutes.js (baru)
  services/peringatanService.js (baru)
  services/laporanService.js (baru)
  app.js
backend/tests/
  peringatan.test.js (baru)
  laporan.test.js (baru)
backend/checkpoints/
  peringatan-laporan-spec-to-plan.yaml
  peringatan-laporan-plan-to-tasks.yaml
backend/implementation-plan-peringatan-laporan.md
```

Tidak ada migration baru yang direncanakan untuk fitur tahap 7; skema mutasi dan batch sudah tersedia. Migration tetap harus dipertimbangkan ulang bila data/schema implementasi berbeda saat validasi.

## Strategi Pengujian

- **appType**: API-only REST.
- **Critical user journeys**:
  1. Kepala Lab atau Laboran mengambil daftar bahan menipis dan mendapatkan hanya bahan aktif dengan stok tersedia pada atau di bawah batas minimum.
  2. Kepala Lab atau Laboran memfilter dan melihat log mutasi beserta pengguna, batch, sumber, dan waktu.
  3. Kepala Lab mengambil laporan ganjil/genap dan menerima stok awal, masuk, keluar, akhir, serta rincian sumber yang benar.
  4. Parameter periode dan role tidak valid ditolak sesuai 400/401/403.
  5. Batch kedaluwarsa tidak ikut dihitung sebagai stok tersedia dan tidak memunculkan stok negatif.
- **primaryValidationStack**: Vitest + Supertest untuk contract test dan mock MySQL query; uji agregasi SQL pada MySQL test bila tersedia.
- **fallbackMatrix**:
  - `infra-tier`: MySQL test lokal → mock `pool` Vitest. Gap: fallback mock tidak membuktikan agregasi SQL/datum real.
  - `browser-tier`: tidak ada alur browser pada rencana backend ini → integrasi frontend menunggu kontrak.
- **Environment requirements**: Node.js, npm, MySQL/MariaDB untuk uji SQL bila tersedia, serta environment test untuk JWT.
- **knownGaps**: Mock pool hanya membuktikan bentuk query dan mapper; perhitungan periode perlu diuji terhadap MySQL untuk tanggal dan timezone.
- **Test data strategy**: fixture terisolasi dengan bahan aktif/nonaktif, batch unexpired/expired, mutasi semua sumber, dan pengguna dengan ketiga role.
- **Acceptance criteria**: semua tes lulus; 401/403/400 sesuai; stok tersedia mengecualikan batch kedaluwarsa; peringatan termasuk batas sama; periode ganjil/genap benar; jumlah stok awal/mutasi/akhir konsisten; body dan pagination cocok OpenAPI.
- **Validation review expectations**: peninjau memastikan tidak ada perubahan data pada endpoint baca, filter dinyatakan sebagai parameterized SQL, role dibatasi tepat, dan laporan tidak mengabaikan mutasi dari sumber yang sudah didukung.

## Tahapan dan Task

### Fase 1: Fondasi kontrak

- [x] T001 [Cross-cutting] [Plan:1.1] Tambahkan Zod schema query mutasi dan parameter laporan, termasuk `tahun_ajaran`, `semester`, filter tanggal, serta pagination di `backend/src/controllers/laporanController.js`.
- [x] T002 [Cross-cutting] [Plan:1.1] Tambahkan helper mapper desimal, periode, pengguna ringkas, dan bentuk `StokMenipis`/`Mutasi`/`LaporanMutasi` di `backend/src/services/peringatanService.js` dan `backend/src/services/laporanService.js`.
- [x] T003 [Cross-cutting] [Plan:5.1] Tambahkan route peringatan/laporan dan mount pada `backend/src/app.js` dengan middleware auth/role di `backend/src/routes/peringatanRoutes.js`, `backend/src/routes/laporanRoutes.js`, dan `backend/src/routes/mutasiRoutes.js`.

### Fase 2: Peringatan stok minimum

- [x] T004 [P] [US1] [Plan:2.1] Implementasikan agregasi stok tersedia per bahan aktif yang mengecualikan batch kedaluwarsa di `backend/src/services/peringatanService.js`.
- [x] T005 [P] [US1] [Plan:2.1,5.1] Implementasikan controller/route `GET /peringatan/stok-menipis` untuk role `kepala_lab` dan `laboran`.
- [x] T006 [P] [US1] [Plan:2.1,6.1] Tambahkan tes bahan aktif/nonaktif, stok di bawah/sama/di atas batas, batch kedaluwarsa, dan role di `backend/tests/peringatan.test.js`.

### Fase 3: Log mutasi

- [x] T007 [P] [US2] [Plan:3.1] Implementasikan kueri log mutasi dengan join batch/bahan/pengguna serta filter dan pagination di `backend/src/services/laporanService.js`.
- [x] T008 [P] [US2] [Plan:3.1,5.1] Implementasikan controller/route `GET /mutasi` untuk role `laboran` dan `kepala_lab`.
- [x] T009 [P] [US2] [Plan:3.1,6.1] Tambahkan tes filter bahan/batch/jenis/sumber/tanggal, urutan, pagination, response, dan role di `backend/tests/laporan.test.js`.

### Fase 4: Laporan semester

- [x] T010 [US3] [Plan:4.1] Implementasikan validasi dan helper periode ganjil/genap untuk format `tahun_ajaran=YYYY/YYYY` di `backend/src/services/laporanService.js`.
- [x] T011 [US3] [Plan:4.1] Implementasikan perhitungan `stok_awal` dari seluruh mutasi sebelum tanggal mulai semester di `backend/src/services/laporanService.js`.
- [x] T012 [US3] [Plan:4.1] Implementasikan total masuk/keluar dan rincian berdasarkan sumber mutasi pada rentang tanggal semester di `backend/src/services/laporanService.js`.
- [x] T013 [US3] [Plan:4.1] Implementasikan `stok_akhir = stok_awal + total_masuk - total_keluar` dan mapper schema `LaporanMutasi`.
- [x] T014 [US3] [Plan:4.1,5.1] Implementasikan controller/route `GET /laporan/mutasi` hanya untuk role `kepala_lab`.
- [x] T015 [P] [US3] [Plan:4.1,6.1] Tambahkan tes periode ganjil/genap, invalid format/tahun/semester, stok awal, rincian sumber, dan stok akhir di `backend/tests/laporan.test.js`.

### Fase 5: Pengujian dan validasi akhir

- [x] T016 [P] [Cross-cutting] [Plan:5.1,6.1] Tambahkan tes 401/403/400 dan bentuk respons sukses untuk ketiga endpoint baru di `backend/tests/peringatan.test.js` dan `backend/tests/laporan.test.js`.
- [x] T017 [P] [Cross-cutting] [Plan:2.1,3.1,4.1,6.1] Jalankan fixture pembacaan data mutasi dari semua sumber dan pastikan laporan tidak mengubah data pada `batch_bahan`, `bahan`, atau `mutasi_stok`.
- [x] T018 [Cross-cutting] [Plan:6.1] Jalankan `npm test` dari `backend/` dan perbaiki kegagalan unit/contract.
- [x] T019 [Cross-cutting] [Plan:6.1] Bila MySQL test tersedia, jalankan uji agregasi tanggal, semester, dan filter terhadap data nyata untuk memverifikasi timezone dan hasil SQL.
- [x] T020 [Cross-cutting] [Plan:1.1,2.1,3.1,4.1,5.1] Cocokkan respons akhir dengan `docs/api/openapi.yaml` dan pastikan format numeric/date/pagination tetap konsisten.

## Pemetaan Requirement

| REQ ID | Deskripsi | Plan Items | Bukti Implementasi |
|--------|-------------|------------|---------------------|
| REQ-FR-06 | Peringatan stok menipis untuk Kepala Lab/Laboran | 1.1, 2.1, 5.1, 6.1 | `peringatanService.js`, `peringatanRoutes.js`, `peringatan.test.js` |
| REQ-FR-08 | Laporan mutasi per bahan untuk semester yang dipilih | 1.1, 3.1, 4.1, 5.1, 6.1 | `laporanService.js`, endpoint `/mutasi` dan `/laporan/mutasi`, `laporan.test.js` |
| REQ-BR-09 | Peringatan aktif saat stok tersedia <= batas minimum | 1.1, 2.1, 6.1 | agregasi stok tersedia dan tes batas sama |
| REQ-NFR-03 | Integritas stok dan ketercatatan mutasi | 1.1, 2.1, 4.1, 6.1 | kueri baca yang tidak mengubah stok dan konsistensi laporan terhadap mutasi |
| REQ-NFR-07 | Keterlacakan sumber mutasi beserta pengguna dan waktu | 1.1, 3.1, 6.1 | schema mapper log mutasi dan join pengguna/batch |

