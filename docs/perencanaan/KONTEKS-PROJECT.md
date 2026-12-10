# Konteks Project — LogistikLab Backend

Ringkasan dari dokumen **PRD** (Draft, Revisi 3 / Project Charter) dan **Kontrak API** (`openapi.yaml` v1.0.0) yang relevan untuk tim backend.
Kalau ada perbedaan, dokumen asli yang berlaku. Kalau dokumen asli berubah, perbarui file ini juga.

## 1. Produk

Aplikasi web untuk **Laboratorium System Development (Universitas ABC)** yang mengelola permintaan dan stok bahan habis pakai laboratorium. Menggantikan permintaan lewat pesan singkat dan kartu stok kertas.

| Aktor | Peran di sistem |
|---|---|
| Dosen/Asisten Praktikum | Melihat ketersediaan stok, mengajukan kebutuhan bahan sebelum praktikum, memantau status, membatalkan pengajuan |
| Petugas Laboran | Kelola data bahan dan stok masuk, verifikasi pengajuan, penyerahan multi-item (stok terpotong otomatis), pengembalian, penyesuaian stok |
| Kepala Laboratorium | Menerima peringatan stok menipis, melihat laporan mutasi per semester |

**Masalah yang diselesaikan:** bahan sering habis saat hari praktikum karena diminta mendadak, laboran kewalahan mencatat banyak item di kartu stok kertas, dan Kepala Lab tidak punya peringatan stok menipis untuk menentukan waktu pembelian ulang.

**Tujuan:** G1 semua permintaan lewat sistem dan status bisa dilacak; G2 stok terpotong otomatis, tidak pernah negatif, setiap perubahan tercatat; G3 peringatan stok ≤ batas minimum; G4 laporan mutasi per semester otomatis.

**Tugas backend:** menyediakan REST API dan data (basis data, API, logika potong stok otomatis, peringatan stok, laporan mutasi). Tampilan dibuat tim frontend.

**Tim:** Ammar Qussoyyi Akmal (Project Manager), Ahmad Zuhdi Filanda (Backend), Ayesah Lutfiah Maharani (Frontend).

## 2. Stack Backend

- **Node.js LTS** dengan **JavaScript**.
- **Express 5** untuk REST API.
- **MySQL** sebagai basis data relasional, mengikuti skema SQL saat ini.
- **mysql2** untuk koneksi dan query database; kelola perubahan skema melalui SQL migration.
- **Zod** untuk validasi request.
- **bcrypt** untuk hash password dan **JWT** untuk autentikasi.
- **Vitest** dan **Supertest** untuk pengujian.
- **Helmet** untuk header keamanan; batasi konfigurasi CORS ke origin frontend.

Gunakan satu sumber kebenaran untuk skema database. Jika nanti memilih ORM, sepakati apakah migration SQL saat ini dipertahankan atau dipindahkan ke migration tool ORM.

## 3. Role dan Hak Akses

Tahap ini punya tiga role. Backend mengecek **peran** pengguna (`dosen_asisten`, `laboran`, `kepala_lab`) pada setiap endpoint. Tanpa hak akses → 403.

| Peran | Akses (dari `x-peran` di kontrak API) |
|---|---|
| `dosen_asisten` | Lihat bahan, buat/lihat/batalkan pengajuan **miliknya**, lihat detail penyerahan atas pengajuannya |
| `laboran` | Kelola bahan dan batch, lihat semua pengajuan, verifikasi, penyerahan, pengembalian, penyesuaian stok, peringatan, log mutasi |
| `kepala_lab` | Lihat batch, penyesuaian, peringatan stok menipis, log mutasi, laporan mutasi (+ ekspor) |

- Registrasi publik (`POST /auth/register`) **selalu** membuat akun `dosen_asisten`; field `peran` tidak diterima dari client.
- Akun `laboran` dan `kepala_lab` dibuat lewat seeder/database.
- Sebagian endpoint hanya untuk pemilik data (`dosen_asisten (pemilik)`), jadi cek kepemilikan di service, bukan hanya peran.

## 4. Daftar Endpoint

Base URL `/api/v1` (lokal: `http://localhost:3000/api/v1`). Autentikasi JWT di header `Authorization: Bearer <token>`. Kolom Kode mengacu ke FR di PRD.

### Autentikasi

| Method & Path | Peran | Kode |
|---|---|---|
| `POST /auth/register` | publik | FR-01 |
| `POST /auth/login` | publik | FR-01 |
| `POST /auth/logout` | semua | FR-01 |
| `GET /auth/me` | semua | FR-01 |

### Bahan

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /bahan` (query: `search`, `kategori`, `status_aktif`, `page`, `limit`) | semua | FR-02, FR-04 |
| `POST /bahan` | laboran | FR-02 |
| `GET /bahan/:id_bahan` | semua | FR-02 |
| `PUT /bahan/:id_bahan` | laboran | FR-02 |
| `PATCH /bahan/:id_bahan/status` (aktif/nonaktif) | laboran | FR-02 |

### Batch (stok masuk)

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /batch` (query: `id_bahan`, `status_kedaluwarsa`, `masih_ada_stok`, `page`, `limit`) | laboran, kepala_lab | FR-02, FR-07 |
| `POST /batch` | laboran | FR-02 |
| `GET /batch/:id_batch` | laboran, kepala_lab | FR-02 |

### Pengajuan

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /pengajuan` (query: `status`, `tanggal_praktikum_dari/sampai`, `page`, `limit`) | dosen_asisten (miliknya), laboran (semua) | FR-09, FR-10 |
| `POST /pengajuan` | dosen_asisten | FR-03 |
| `GET /pengajuan/:id_pengajuan` | dosen_asisten (pemilik), laboran | FR-09 |
| `POST /pengajuan/:id_pengajuan/verifikasi` | laboran | FR-15 |
| `POST /pengajuan/:id_pengajuan/batal` | dosen_asisten (pemilik) | FR-12 |

### Penyerahan

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /pengajuan/:id_pengajuan/rencana-penyerahan` (pratinjau FEFO, tidak mengubah stok) | laboran | FR-05 |
| `POST /pengajuan/:id_pengajuan/penyerahan` (tanpa body) | laboran | FR-05 |
| `GET /penyerahan/:id_penyerahan` | laboran, dosen_asisten (pemilik pengajuan) | FR-05, NFR-07 |

### Stok (pengembalian dan penyesuaian)

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /pengembalian` · `POST /pengembalian` | laboran | FR-14 |
| `GET /penyesuaian-stok` (query: `id_batch`, `jenis`) | laboran, kepala_lab | FR-13 |
| `POST /penyesuaian-stok` | laboran | FR-13 |

### Peringatan dan Laporan

| Method & Path | Peran | Kode |
|---|---|---|
| `GET /peringatan/stok-menipis` | kepala_lab, laboran | FR-06 |
| `GET /peringatan/kedaluwarsa` | laboran | FR-07 |
| `GET /mutasi` (query: `id_bahan`, `id_batch`, `jenis_mutasi`, `sumber`, `tanggal_dari/sampai`) | laboran, kepala_lab | FR-08, NFR-07 |
| `GET /laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil` | kepala_lab | FR-08 |
| `GET /laporan/mutasi/export?...&format=pdf\|xlsx` | kepala_lab | FR-11 |

### Prioritas fitur (MoSCoW)

| Prioritas | FR |
|---|---|
| Must (9) | FR-01, FR-02, FR-03, FR-04, FR-05, FR-06, FR-08, FR-09, FR-15 |
| Should (3) | FR-07 kedaluwarsa, FR-12 pembatalan, FR-13 penyesuaian stok |
| Could (3) | FR-10 riwayat, FR-11 ekspor PDF/Excel, FR-14 pengembalian |

Kerjakan Must dahulu, lalu Should; Could bila ada sisa waktu.

### Format respons

```json
{ "status": "success", "data": { }, "meta": { "page": 1, "limit": 20, "total": 100 } }
{ "status": "error", "message": "Validasi gagal", "errors": [{ "field": "username", "message": "..." }] }
```

`meta` hanya pada daftar berpaginasi (`page` default 1, `limit` default 20, maksimum 100). Nama field mengikuti kolom ERD. Tanggal `YYYY-MM-DD`, waktu ISO 8601.

| Status | Kapan |
|---|---|
| 400 | Parameter tidak valid (mis. query laporan) |
| 401 | Belum login atau token tidak valid/kedaluwarsa |
| 403 | Login tapi peran tidak berhak |
| 404 | Data tidak ditemukan |
| 409 | Konflik status atau stok (mis. verifikasi bukan dari `diajukan`, stok tidak cukup saat penyerahan, username sudah dipakai) |
| 422 | Validasi atau aturan bisnis gagal |

## 5. Alur dan Status Pengajuan

```text
Diajukan ──► Disetujui ───────────┐
   │    ├──► Disetujui Sebagian ──┼──► Diserahkan
   │    └──► Ditolak              │
   └──► Dibatalkan (hanya dari Diajukan)
```

Nilai status di API: `diajukan`, `disetujui`, `disetujui_sebagian`, `ditolak`, `diserahkan`, `dibatalkan`.

Alur: stok masuk (batch) → pengajuan → verifikasi → penyerahan (potong stok FEFO) → pengembalian (opsional) → penyesuaian stok bila perlu → peringatan → laporan semester.

## 6. Aturan Bisnis

Semua aturan dicek di **service backend**, tidak cukup di frontend.

| Kode | Aturan | Catatan dari kontrak API |
|---|---|---|
| BR-01 | Pengajuan paling lambat H-3 sebelum tanggal praktikum | `tanggal_praktikum` minimal H-3 dari tanggal pengajuan, kalau tidak 422. Detail minimal 1 item, tanpa `id_bahan` ganda, `jumlah_diminta` > 0, bahan harus aktif |
| BR-02 | Pembatalan hanya saat status Diajukan | Selain itu 409 `Pengajuan tidak dapat dibatalkan` |
| BR-03 | Keterangan wajib untuk Disetujui Sebagian dan Ditolak | `disetujui`: semua `jumlah_disetujui` = `jumlah_diminta`. `disetujui_sebagian`: minimal satu item kurang dari diminta. `ditolak`: semua `jumlah_disetujui` = 0. `jumlah_disetujui` tidak boleh melebihi `stok_tersedia`. `id_verifikator` dari pengguna login |
| BR-04 | Penyerahan hanya untuk Disetujui atau Disetujui Sebagian | Selain itu 409 |
| BR-05 | Potong stok memakai FEFO, batch kedaluwarsa tidak dipakai | Batch dipilih dari kedaluwarsa paling cepat |
| BR-06 | Stok tidak boleh negatif | Penyerahan: 409 dan tidak ada perubahan. Penyesuaian kurang: 422 |
| BR-07 | Setiap stok masuk membentuk batch dengan kode batch unik | `kode_batch` dibuat backend, contoh `BTH-20261201-001`. `stok_sisa` awal = `jumlah_awal` |
| BR-08 | Satu satuan baku per bahan | `satuan` tidak bisa diubah bila bahan sudah punya batch (422) |
| BR-09 | Peringatan stok menipis aktif saat stok ≤ batas minimum | Memakai `stok_tersedia`, hanya bahan aktif |
| BR-10 | Peringatan kedaluwarsa untuk sisa masa ≤ 30 hari | `mendekati` = ≤ 30 hari. Hanya batch dengan `stok_sisa` > 0 |
| BR-11 | Penyesuaian stok wajib beralasan | `alasan` 3–100 karakter |
| BR-12 | Pengembalian dicatat ke batch asal sebagai mutasi masuk | Total pengembalian per `id_detail_penyerahan` tidak boleh melebihi `jumlah_diserahkan` (422) |

### Catatan perhitungan stok dan laporan

- `stok_tersedia` = jumlah `stok_sisa` dari batch yang **belum** kedaluwarsa. `stok_total` = seluruh `stok_sisa`, termasuk batch kedaluwarsa.
- `status_kedaluwarsa` batch: `sudah_kedaluwarsa`, `mendekati`, `aman`, `tanpa_kedaluwarsa`.
- `POST /pengajuan/:id/penyerahan` berjalan dalam **satu transaksi database**: hitung ulang alokasi FEFO, kurangi `stok_sisa`, buat `penyerahan` + `detail_penyerahan`, catat mutasi `keluar` (sumber `penyerahan`), ubah status jadi `diserahkan`.
- Mutasi punya `jenis_mutasi` (`masuk`/`keluar`) dan `sumber` (`batch_baru`, `penyerahan`, `pengembalian`, `penyesuaian`). Setiap endpoint yang mengubah stok harus mencatat mutasi.
- Laporan mutasi: `stok_akhir = stok_awal + total_masuk − total_keluar`; `stok_awal` dari seluruh mutasi sebelum `tanggal_mulai` semester. Semester ganjil = 1 Agustus (tahun pertama) s.d. 31 Januari (tahun kedua); genap = 1 Februari s.d. 31 Juli (tahun kedua). Format `tahun_ajaran` `YYYY/YYYY`.
- Peringatan stok menipis tidak memakai push; frontend polling endpoint `GET /peringatan/stok-menipis`.

## 7. Data

Rancangan ERD final disusun di Tahap 3. Entitas dari PRD dan skema kontrak API:

| Entitas | Atribut utama |
|---|---|
| Pengguna | `id_pengguna`, `nama`, `username`, password ter-hash, `peran` |
| Bahan (master) | `id_bahan`, `nama_bahan`, `kategori` (bahan/alat), `satuan`, `batas_minimum`, `status_aktif`, `lokasi_simpan` |
| Batch stok | `id_batch`, `kode_batch`, `id_bahan`, `jumlah_awal`, `stok_sisa`, `tanggal_masuk`, `tanggal_kedaluwarsa` (opsional), `id_pengguna` |
| Pengajuan | `id_pengajuan`, `mata_praktikum`, `tanggal_praktikum`, `tanggal_pengajuan`, `status`, `keterangan`, pengaju, `id_verifikator` |
| Detail pengajuan | `id_detail_pengajuan`, bahan, `jumlah_diminta`, `jumlah_disetujui` |
| Penyerahan + detail | `id_penyerahan`, `id_pengajuan`, `waktu_penyerahan`, petugas; detail: `id_detail_penyerahan`, `id_batch`, `jumlah_diserahkan` |
| Pengembalian | `id_pengembalian`, `id_detail_penyerahan`, `id_batch`, `jumlah_sisa`, `waktu_pengembalian` |
| Penyesuaian stok | `id_kelola`, `id_batch`, `jenis` (tambah/kurang), `jumlah`, `alasan`, `waktu_kelola`, pengguna |
| Mutasi stok | `id_mutasi`, `id_batch`, `jenis_mutasi`, `sumber`, `jumlah`, `waktu_mutasi`, pengguna |

Data awal data master: Sarung Tangan Latex, Kertas Saring, Masker, Kertas Indikator pH, Kapas, Tisu, Aluminium Foil, Trash Bag.

## 8. Kebutuhan Non-Fungsional yang Menyangkut Backend

| Kode | Target | Cara ukur |
|---|---|---|
| NFR-01 | Halaman utama dimuat ≤ 3 detik pada jaringan kampus | Chrome DevTools, rata-rata 5 kali. Jaga query `GET /bahan` (hitung stok) tetap ringan |
| NFR-02 | Password ter-hash, akses dibatasi sesuai peran | Periksa tabel pengguna, uji akses tiap peran |
| NFR-03 | Stok tidak negatif, setiap perubahan stok tercatat | Penyerahan melebihi stok ditolak, mutasi cocok dengan stok |
| NFR-04 | Penyerahan multi-item ≤ 5 langkah (sisi UI) | Uji tugas bersama Laboran |
| NFR-05 | Chrome, Edge, Firefox, responsif | Uji manual (sisi frontend) |
| NFR-06 | Satu satuan baku per bahan, input satuan tidak sesuai ditolak | Uji input satuan berbeda |
| NFR-07 | Setiap penyerahan mencatat pengguna, waktu, jumlah | Cek catatan penyerahan |

Acuan mutu: ISO/IEC 25010. Password: OWASP Password Storage Cheat Sheet (password 8–72 karakter pada kontrak API).

## 9. Di Luar Cakupan

Peminjaman dan pengembalian alat (kategori alat hanya label), pengadaan/pembelian, integrasi sistem keuangan atau akademik, aplikasi mobile native, penjadwalan praktikum, notifikasi WhatsApp/email, SDS digital. Jangan dikerjakan sebelum semua kebutuhan **Must** selesai.

## 10. Risiko yang Menyangkut Backend

- **Scope creep:** permintaan baru dicatat PM dan dinilai dengan MoSCoW.
- **Bahan kimia kompleks** (satuan beragam, kedaluwarsa): satu satuan baku per bahan.
- **Waktu implementasi singkat:** Must dahulu, lalu Should, Could bila ada sisa waktu.

## 11. Pertanyaan Terbuka

Kebutuhan masih bersumber dari diskusi tim dan belum divalidasi langsung dengan aktor (rencana: Tahap 2 lewat tinjauan BPMN to-be). Kalau sudah dijawab, catat di sini.

- [ ] Validasi FR/NFR dan kriteria penerimaan dengan perwakilan Dosen/Asisten, Laboran, dan Kepala Lab
- [ ] Aturan bisnis stok untuk bahan kimia (satuan, kedaluwarsa), dirinci Backend
- [ ] Alur pengguna tiap aktor, dirinci Frontend
- [ ] Penyelarasan prioritas: FR-07 berstatus Should di PRD, tetapi `GET /batch` di kontrak API menulis "Must (FR-02, FR-07)"
- [ ] `GET /pengajuan` untuk `kepala_lab` saat ini 403; konfirmasi apakah Kepala Lab perlu melihat pengajuan
