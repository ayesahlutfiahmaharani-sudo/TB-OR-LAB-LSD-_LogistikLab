# Implementation Plan: Autentikasi, Role, Bahan, dan Batch

**Tanggal**: 2026-12-10 | **Acuan**: `docs/perencanaan/PRD_LogistikLab.md`, `docs/api/openapi.yaml`, `backend/README.md`

## Ringkasan

Lengkapi backend Express yang sudah memiliki registrasi, login, logout, dan profil pengguna dengan middleware otorisasi berbasis role. Implementasikan endpoint master bahan dan batch stok sesuai kontrak OpenAPI, memakai pola service/controller/routes dan query MySQL yang sudah dipakai. Autentikasi yang ada dipertahankan dan diuji, bukan dibuat ulang.

## Konteks Teknis

- **Bahasa/runtime**: JavaScript ES modules, Node.js.
- **Dependensi**: Express 5, mysql2, Zod, bcrypt, jsonwebtoken; Vitest dan Supertest untuk tes.
- **Penyimpanan**: MySQL/MariaDB, skema yang ada di `backend/database/migrations/schema.sql`.
- **API**: `/api/v1`; Bearer JWT; format respons sukses/error mengikuti OpenAPI.
- **Performa**: pagination dengan `page` dan `limit` (maksimum 100) sesuai kontrak.
- **Batasan penting**: jangan izinkan client memilih role saat registrasi; batasi semua perubahan bahan/batch ke role yang ditentukan; simpan stok batch dan mutasi stok secara atomik.

## Pemeriksaan Prinsip

Tidak ditemukan `constitution.md`. Rencana mengikuti prinsip yang sudah tertulis di `backend/README.md`: gunakan OpenAPI sebagai kontrak, validasi input dengan Zod, query parameterized, pisahkan routes/controllers/services, gunakan migration hanya bila skema memang perlu berubah, dan jangan membocorkan kredensial. Skema saat ini sudah menyediakan tabel pengguna, bahan, batch, mutasi, dan pencabutan token; tidak direncanakan perubahan skema.

## Pedoman yang Diterapkan

Tidak ada pedoman migrasi framework yang relevan untuk penambahan fitur Node.js/Express ini. Implementasi akan mengikuti pola dan versi dependensi yang sudah ada.

## Langkah Implementasi

### Langkah 1: Middleware role dan perlindungan route autentikasi

- **Requirements**: FR-01, NFR-02.
- **Design inputs**: role endpoint pada `docs/api/openapi.yaml`; autentikasi JWT dan larangan privilege escalation pada `backend/README.md`.
- **Deskripsi**: buat middleware otorisasi role yang menerima daftar role, menghasilkan 403 dengan format error konsisten, dan dipasang sesudah `authenticate`. Registrasi/login tetap publik; logout/profil tetap mensyaratkan token. Peran berasal dari pengguna yang diverifikasi database, bukan klaim role dari request.

### Langkah 2: Endpoint master bahan

- **Requirements**: FR-02, FR-04, NFR-06, BR-08.
- **Design inputs**: endpoint dan skema `Bahan` di OpenAPI; tabel `bahan` dan relasi `batch_bahan` pada schema.sql.
- **Deskripsi**: implementasikan daftar dan detail bahan untuk semua pengguna terautentikasi; buat, ubah, dan ubah status hanya untuk laboran. Daftar mendukung pencarian, kategori, status aktif, pagination, serta `stok_total` dan `stok_tersedia` sesuai definisi OpenAPI. Tolak perubahan satuan setelah bahan memiliki batch. Terjemahkan enum kategori database ke nilai API yang dinyatakan kontrak.

### Langkah 3: Endpoint batch stok

- **Requirements**: FR-02, BR-07, NFR-03.
- **Design inputs**: endpoint dan skema `Batch`/`BatchInput` di OpenAPI; tabel `batch_bahan` dan `mutasi_stok` pada schema.sql.
- **Deskripsi**: implementasikan daftar/detail batch untuk laboran dan kepala lab, serta pencatatan stok masuk hanya untuk laboran. Dukung filter bahan, status kedaluwarsa, ketersediaan stok, dan pagination. Pembuatan batch menghasilkan kode unik, menginisialisasi `stok_sisa` dari `jumlah_awal`, dan membuat mutasi masuk dalam transaksi yang sama. Pertahankan enum internal database (`stok_masuk`) dan petakan ke istilah API (`batch_baru`) bila ditampilkan melalui kontrak.

## Struktur yang Ditargetkan

```text
backend/src/
  middleware/authorizeRoles.js
  controllers/bahanController.js
  controllers/batchController.js
  routes/bahanRoutes.js
  routes/batchRoutes.js
  services/bahanService.js
  services/batchService.js
  app.js
backend/tests/
  auth.test.js
  bahan.test.js
  batch.test.js
```

Struktur mengikuti service/controller/routes yang sudah ada; tidak menambah ORM, dependency, maupun lapisan model baru.

## Strategi Pengujian

- **Tipe aplikasi**: REST API.
- **Stack validasi**: Vitest + Supertest; mock `pool` untuk uji kontrak endpoint dan transaksi.
- **Skenario kritis**:
  1. Token hilang/tidak valid mendapat 401; role tidak sesuai mendapat 403; role yang benar dapat mengakses route.
  2. Registrasi publik tetap membuat `dosen_asisten` dan menolak field role.
  3. Daftar/detail bahan menghitung stok total dan stok tersedia dengan benar serta menerapkan filter/pagination.
  4. Perubahan satuan bahan yang telah memiliki batch ditolak; endpoint tulis bahan ditolak bagi non-laboran.
  5. Batch dapat difilter oleh status kedaluwarsa/stok; role yang tidak berhak ditolak.
  6. Pembuatan batch menulis batch dan mutasi masuk dalam satu transaksi, membuat kode unik, dan me-rollback keduanya bila salah satu penulisan gagal.
- **Kriteria lulus**: tes terarah dan `npm test` lulus; response, role, status HTTP, dan field cocok dengan OpenAPI; tidak ada perubahan stok tanpa mutasi yang berpasangan.
- **Kebutuhan infrastruktur**: tes endpoint menggunakan mock; verifikasi integrasi tambahan terhadap MySQL dapat dilakukan bila lingkungan database tersedia.

## Tahapan dan Task

### Fase 1: Fondasi autentikasi dan role

- [x] T001 [Plan:1.1] Tambahkan middleware otorisasi role dengan respons 403 standar di `backend/src/middleware/authorizeRoles.js`.
- [x] T002 [Plan:1.1] Uji penolakan tanpa token, token tidak valid, role tidak sesuai, dan role yang diizinkan melalui tes endpoint bahan/batch; pertahankan tes registrasi/login/logout di `backend/tests/auth.test.js`.

### Fase 2: Master bahan

- [x] T003 [Plan:2.1] Implementasikan query daftar/detail, kalkulasi stok, dan operasi tulis bahan di `backend/src/services/bahanService.js`.
- [x] T004 [Plan:2.1] Tambahkan controller dan route bahan dengan validasi Zod serta otorisasi sesuai kontrak di `backend/src/controllers/bahanController.js`, `backend/src/routes/bahanRoutes.js`, dan mount route di `backend/src/app.js`.
- [x] T005 [Plan:2.1] Tambahkan tes endpoint bahan untuk role, validasi, filter/pagination, stok, satuan, dan data tidak ditemukan di `backend/tests/bahan.test.js`.

### Fase 3: Batch stok

- [x] T006 [Plan:3.1] Implementasikan daftar/detail batch dan transaksi pembuatan batch plus mutasi masuk di `backend/src/services/batchService.js`.
- [x] T007 [Plan:3.1] Tambahkan controller dan route batch dengan validasi serta role laboran/kepala lab di `backend/src/controllers/batchController.js`, `backend/src/routes/batchRoutes.js`, dan mount route di `backend/src/app.js`.
- [x] T008 [Plan:3.1] Tambahkan tes filter, otorisasi, kode batch, transaksi/rollback, dan kesesuaian respons OpenAPI di `backend/tests/batch.test.js`.

## Pemetaan Requirement

| Requirement | Deskripsi | Plan Items | Bukti Implementasi |
|---|---|---|---|
| FR-01 | Login/logout dan hak akses berdasarkan role | 1.1 | `authorizeRoles.js`, `auth.test.js`, route auth |
| NFR-02 | Password ter-hash dan akses sesuai role | 1.1 | `authorizeRoles.js`, `auth.test.js`, `bahan.test.js`, `batch.test.js` |
| FR-02 | Kelola master bahan dan catat stok masuk sebagai batch | 2.1, 3.1 | `bahanService.js`, `batchService.js`, controllers/routes terkait |
| FR-04 | Dosen/asisten dapat melihat ketersediaan stok tanpa mengubahnya | 2.1 | `bahanRoutes.js`, `bahanService.js`, `bahan.test.js` |
| NFR-06 | Satu satuan baku per bahan | 2.1 | `bahanService.js`, `bahan.test.js` |
| BR-07 | Setiap stok masuk membentuk batch dengan kode unik | 3.1 | `batchService.js`, `batch.test.js` |
| BR-08 | Setiap bahan memiliki satu satuan baku | 2.1 | `bahanService.js`, `bahan.test.js` |
| NFR-03 | Perubahan stok dicatat dan stok tidak negatif | 3.1 | `batchService.js`, `batch.test.js` |

## Catatan untuk Persetujuan

1. Implementasi memakai schema database yang tersedia tanpa migration baru.
2. Sumber mutasi disimpan sebagai `stok_masuk` mengikuti enum database, lalu dipetakan ke `batch_baru` sesuai kontrak API bila field sumber diekspos.
3. Rencana ini hanya mencakup autentikasi/otorisasi, master bahan, dan endpoint batch; endpoint pengajuan, penyerahan, pengembalian, peringatan, dan laporan tetap di luar cakupan.
