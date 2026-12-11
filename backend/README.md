# Panduan Backend LogistikLab

Dokumen ini menjadi titik awal pengerjaan backend. Untuk kebutuhan produk dan aturan bisnis lengkap, rujuk [PRD](../docs/perencanaan/PRD_LogistikLab.md). Untuk bentuk endpoint dan payload, rujuk [kontrak OpenAPI](../docs/api/openapi.yaml); kontrak tersebut menjadi acuan integrasi frontend.

## 1. Stack yang disarankan

- **Node.js LTS** dengan **JavaScript**
- **Express 5** untuk REST API
- **MySQL 8 / MariaDB** sebagai database relasional, mengikuti skema SQL saat ini
- **mysql2** untuk koneksi dan query database; kelola perubahan skema melalui SQL migration
- **Zod** untuk validasi request
- **bcrypt** untuk hash password dan **JWT** untuk autentikasi
- **Vitest** dan **Supertest** untuk pengujian
- **Helmet** untuk header keamanan; konfigurasi CORS dibatasi ke origin frontend

Gunakan satu sumber kebenaran untuk skema database. Jika nanti memilih ORM, sepakati bersama apakah migration SQL saat ini akan dipertahankan atau dipindahkan ke migration tool ORM.

## 2. Konvensi API

- Base path: `/api/v1`
- Token: `Authorization: Bearer <token>`
- Respons sukses: `{ "status": "success", "data": ..., "meta": ... }`
- Respons error: `{ "status": "error", "message": "...", "errors": ... }`
- Tanggal: `YYYY-MM-DD`; timestamp: ISO 8601
- Jangan mengubah path, nama field, atau bentuk respons tanpa memperbarui OpenAPI dan mengoordinasikannya dengan frontend.
- Logout mencabut JWT yang sedang digunakan; tabel `auth_token_revocations` harus tersedia dari schema database. Untuk database yang sudah ada, jalankan migration `database/migrations/002_auth_token_revocations.sql`.

Endpoint utama mencakup autentikasi, bahan, batch stok, pengajuan, penyerahan, pengembalian, penyesuaian stok, peringatan, mutasi, dan laporan. Lihat OpenAPI untuk daftar endpoint, role yang diizinkan, skema payload, serta kode respons.

## 3. Struktur folder target yang disepakati

```text
backend/
  src/
    config/           # koneksi database dan konfigurasi environment
    controllers/      # menerima request dan memanggil service
    services/         # aturan bisnis, misalnya FEFO dan pemotongan stok
    models/           # akses data dan representasi entitas
    routes/           # definisi endpoint per modul
    middleware/       # autentikasi JWT, role, validasi, error handler
    utils/            # helper yang dipakai lintas modul
    app.js            # setup Express, middleware, dan routes
    server.js         # memulai server
  database/
    migrations/
      schema.sql      # skema awal saat ini; pecah menjadi migration berversi
    seeders/
      seed.sql        # data awal/pengembangan
    ERD.png
  tests/
  .env.example
  .gitignore
  package.json
```

Alur request: `routes` → `controllers` → `services` → `models`. Controller fokus pada HTTP; service menjaga aturan bisnis; model menangani akses data. Jangan menaruh perhitungan stok di route atau controller.

## 4. Entitas inti

Model awal yang perlu ditinjau bersama ERD:

- **Pengguna**: identitas, username/kredensial ter-hash, dan peran.
- **Bahan**: nama, kategori, satuan baku, batas minimum, lokasi, dan status aktif.
- **Batch stok**: bahan, kode batch, jumlah tersisa, tanggal masuk, dan tanggal kedaluwarsa opsional.
- **Pengajuan** dan **detail pengajuan**: pemohon, mata praktikum, tanggal praktikum, status, bahan, jumlah diminta, dan jumlah disetujui.
- **Mutasi stok**: batch, jenis masuk/keluar, jumlah, sumber/alasan, pengguna, dan waktu.
- Entitas penyerahan, pengembalian, atau penyesuaian dapat mengikuti rancangan ERD dan kebutuhan audit di OpenAPI.

Gunakan migration untuk semua perubahan skema; jangan mengandalkan perubahan manual pada database lokal.

## 5. Aturan bisnis yang wajib dijaga

1. Registrasi publik hanya membuat akun `dosen_asisten`; role istimewa tidak boleh ditentukan oleh client.
2. Akses endpoint harus memeriksa autentikasi **dan** role yang sesuai.
3. Pengajuan harus mematuhi aturan H-3 sebelum tanggal praktikum.
4. Pembatalan hanya diperbolehkan saat status `Diajukan`.
5. Keterangan wajib untuk keputusan `Disetujui Sebagian` dan `Ditolak`.
6. Penyerahan hanya untuk pengajuan `Disetujui` atau `Disetujui Sebagian`.
7. Penyerahan menggunakan FEFO dan tidak mengambil batch yang sudah kedaluwarsa.
8. Stok tidak boleh negatif. Pengurangan stok dan pencatatan mutasi harus berhasil atau gagal bersama-sama.
9. Pengembalian dicatat ke batch asal; penyesuaian stok wajib memiliki alasan.
10. Stok tersedia untuk peringatan minimum tidak menghitung batch kedaluwarsa; ikuti definisi di OpenAPI.

**Penyerahan stok perlu aman terhadap permintaan bersamaan.** Jalankan pemilihan batch, pengurangan stok, perubahan status, dan pembuatan mutasi dalam satu transaksi MySQL. Kunci baris batch yang dipakai saat stok dihitung/dikurangi (misalnya dengan `SELECT ... FOR UPDATE`). Tambahkan test untuk memastikan dua penyerahan bersamaan tidak membuat stok negatif.

## 6. Urutan implementasi

1. Sepakati stack/versi, ERD, variabel environment, dan keputusan autentikasi yang belum ditetapkan.
2. Inisialisasi proyek JavaScript dan Express, konfigurasi environment, validasi input, logging/error handling, serta koneksi MySQL.
3. Buat migration dan seeder untuk role serta data uji yang aman.
4. Implementasikan autentikasi, middleware role, dan endpoint `bahan`/`batch`.
5. Implementasikan pengajuan dan verifikasi.
6. Implementasikan penyerahan FEFO dalam transaksi beserta mutasi dan test konkurensi.
7. Implementasikan peringatan stok minimum dan laporan mutasi per semester.
8. Cocokkan seluruh endpoint dan respons dengan OpenAPI, lalu uji integrasi dengan frontend.
9. Kerjakan fitur Should/Could setelah fitur Must dan integrasi inti stabil.

## 7. Konfigurasi dan cara menjalankan

Salin `.env.example` menjadi `.env`, lalu isi `DB_PASSWORD` dan ganti `JWT_SECRET` dengan secret acak minimal 32 karakter. Jangan commit `.env` atau membagikan secret. Aplikasi memvalidasi konfigurasi saat startup dan mengecek koneksi MySQL sebelum membuka port.

Jalankan dari folder `backend/`:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Server melayani API pada `http://localhost:3000/api/v1`; Swagger UI tersedia di `http://localhost:3000/api-docs/` dan spesifikasi JSON di `http://localhost:3000/api-docs/openapi.json`. UI menggunakan kontrak `docs/api/openapi.yaml` yang sama. Endpoint pemeriksaan awal tersedia di `http://localhost:3000/health`. `npm start` menjalankan server tanpa mode watch, sedangkan `npm test` menjalankan unit/contract test.

Tes integrasi MySQL nyata dijalankan terpisah pada database khusus yang namanya berakhiran `_test` dan sudah memiliki schema:

```powershell
$env:DB_NAME = 'logistiklab_test'
npm run test:integration
Remove-Item Env:\DB_NAME
```

Tes akan menolak berjalan bila nama database tidak berakhiran `_test`, agar fixture tidak masuk ke database pengembangan atau produksi. Pastikan MySQL aktif dan database sudah dibuat sebelum menjalankan server atau tes integrasi.

## 8. Kriteria selesai untuk setiap fitur

- Memenuhi perilaku dan akses role pada PRD/OpenAPI.
- Input tidak valid menghasilkan respons error yang konsisten.
- Aturan bisnis penting memiliki test yang fokus.
- Perubahan skema disertai migration.
- Tidak membocorkan password, token, atau rahasia ke response/log.
- Perubahan API terdokumentasi dan tetap cocok dengan frontend.
