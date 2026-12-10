# PRD — LogistikLab

**Sistem Permintaan Alat dan Bahan Habis Pakai Laboratorium**

| Item | Keterangan |
| --- | --- |
| Nama produk | LogistikLab |
| Penyelenggara | Laboratorium *System Development* |
| Pemilik dokumen | Ammar Qussoyyi Akmal (Project Manager) |
| Tim | Ahmad Zuhdi Filanda (Backend), Ayesah Lutfiah Maharani (Frontend) |
| Sumber | Dokumen Perencanaan LogistikLab (Revisi 3) / Project Charter |
| Tahap SDLC | Tahap 1: Planning & Requirement Analysis |
| Status | Draft, menunggu masukan pembimbing/mentor dan validasi aktor (Tahap 2) |
| Platform | Aplikasi web responsif (Chrome, Edge, Firefox) |

---

## 1. Ringkasan Produk

LogistikLab adalah aplikasi web untuk mengelola permintaan dan stok bahan habis pakai laboratorium. Aplikasi ini menggantikan permintaan lewat pesan singkat dan pencatatan stok memakai kartu kertas. Tiga peran memakai sistem ini:

- **Dosen/Asisten Praktikum** mengajukan kebutuhan bahan sebelum praktikum dan memantau statusnya.
- **Petugas Laboran** memverifikasi permintaan, menyerahkan bahan (stok terpotong otomatis), dan mengelola stok.
- **Kepala Laboratorium** menerima peringatan stok menipis dan melihat laporan mutasi per semester.

## 2. Latar Belakang dan Masalah

Di laboratorium sentral Universitas ABC:

1. Dosen/Asisten meminta bahan secara mendadak lewat pesan singkat. Pada hari praktikum, bahan yang dibutuhkan sering ternyata habis di gudang.
2. Laboran kewalahan mencatat keluar-masuk banyak bahan sekaligus dalam satu kegiatan praktikum memakai kartu stok kertas.
3. Kepala Laboratorium sulit menentukan waktu pembelian ulang karena tidak ada peringatan stok menipis.

### Rumusan masalah

1. Bagaimana Dosen/Asisten mengajukan kebutuhan bahan sebelum jadwal praktikum secara terstruktur?
2. Bagaimana Laboran memverifikasi ketersediaan dan mencatat penyerahan banyak item sekaligus tanpa kartu stok manual?
3. Bagaimana Kepala Laboratorium mengetahui stok menipis dan memantau mutasi barang setiap semester?

## 3. Tujuan dan Indikator Keberhasilan

**Tujuan umum:** membangun sistem pengajuan bahan habis pakai laboratorium yang menggantikan pencatatan stok manual dan permintaan lewat pesan singkat.

| No. | Tujuan khusus | Indikator keberhasilan | Terkait |
| --- | --- | --- | --- |
| G1 | Menangani seluruh permintaan bahan sebelum jadwal praktikum | Semua permintaan diajukan lewat sistem dengan status yang dapat dilacak | FR-03, FR-09, FR-15 |
| G2 | Mengelola stok secara otomatis setelah verifikasi | Stok terpotong otomatis saat penyerahan, tidak pernah negatif, setiap perubahan tercatat | FR-05, NFR-03 |
| G3 | Memberi peringatan saat stok mencapai batas minimum | Peringatan tampil bila stok ≤ batas minimum | FR-06 |
| G4 | Menghasilkan laporan mutasi per semester otomatis | Laporan memuat stok awal, masuk, keluar, dan stok akhir per bahan | FR-08 |

Target terukur lain ada pada Bagian 9 (NFR): halaman utama dimuat ≤ 3 detik dan penyerahan multi-item selesai dalam ≤ 5 langkah.

## 4. Pengguna dan Aktor

| Aktor | Masalah saat ini | Kebutuhan terhadap sistem |
| --- | --- | --- |
| Dosen atau Asisten Praktikum | Meminta bahan mendadak lewat pesan singkat; bahan sering habis saat hari praktikum | Melihat ketersediaan stok, mengajukan daftar bahan sebelum praktikum, melihat status, membatalkan pengajuan |
| Petugas Laboran | Kewalahan mencatat banyak item dengan kartu stok kertas | Memverifikasi ketersediaan, menyerahkan bahan dengan stok terpotong otomatis, input banyak item sekaligus, mencatat stok masuk, pengurangan tak terduga, dan pengembalian |
| Kepala Laboratorium | Tidak ada peringatan stok menipis; sulit menentukan waktu pembelian ulang | Menerima peringatan stok menipis, melihat laporan mutasi per semester |

## 5. Ruang Lingkup

### 5.1 In-Scope

1. Manajemen data master bahan habis pakai (nama, kategori bahan atau alat, satuan, batas minimum, lokasi simpan).
2. Pencatatan stok masuk per batch (jumlah, tanggal masuk, tanggal kedaluwarsa bila ada) sebagai mutasi masuk.
3. Pengajuan permintaan oleh Dosen/Asisten (mata praktikum, tanggal praktikum, bahan dan jumlah).
4. Tampilan ketersediaan stok untuk Dosen/Asisten (hanya lihat).
5. Tampilan status dan riwayat permintaan, serta pembatalan selama berstatus Diajukan.
6. Verifikasi ketersediaan stok oleh Laboran.
7. Penyerahan bahan dengan pemotongan stok otomatis.
8. Pencatatan keluar-masuk banyak item dalam satu kegiatan praktikum.
9. Pengurangan stok untuk kejadian tak terduga (pecah, rusak, kedaluwarsa) dan pencatatan pengembalian bahan tidak terpakai.
10. Peringatan stok menipis, peringatan mendekati kedaluwarsa, dan pengelompokan bahan menurut status kedaluwarsa.
11. Laporan mutasi barang per semester.
12. Autentikasi dan hak akses berdasarkan peran.

### 5.2 Out-of-Scope

1. Peminjaman dan pengembalian alat laboratorium. Kategori alat pada data master hanya berfungsi sebagai label.
2. Pengadaan atau pembelian bahan. Sistem hanya mencatat penambahan stok setelah bahan diterima.
3. Integrasi dengan sistem keuangan atau akademik kampus.
4. Aplikasi mobile native.
5. Penjadwalan praktikum. Dosen/Asisten mengisi tanggal praktikum pada form pengajuan.
6. Notifikasi WhatsApp/email (butuh layanan pihak ketiga).
7. Pengelolaan lembar data keselamatan (SDS) digital.

## 6. Alur Proses Bisnis

1. **Stok masuk.** Laboran mencatat bahan masuk sebagai batch baru (jumlah, tanggal masuk, tanggal kedaluwarsa bila ada). Sistem membuat kode batch unik dan mencatat mutasi masuk.
2. **Pengajuan.** Dosen/Asisten melihat ketersediaan stok, lalu membuat pengajuan (mata praktikum, tanggal praktikum, satu bahan atau lebih beserta jumlah). Status menjadi **Diajukan**.
3. **Pembatalan.** Selama berstatus Diajukan, pengajuan dapat dibatalkan. Status menjadi **Dibatalkan**.
4. **Verifikasi.** Laboran memeriksa ketersediaan dan menetapkan status **Disetujui**, **Disetujui Sebagian** (dengan keterangan), atau **Ditolak** (dengan keterangan).
5. **Penyerahan.** Laboran mengonfirmasi penyerahan. Sistem memotong stok dari batch sesuai aturan FEFO, mencatat mutasi keluar, dan mengubah status menjadi **Diserahkan**.
6. **Pengembalian.** Setelah praktikum, bahan tidak terpakai dikembalikan ke Laboran. Sistem menambah stok pada batch asal dan mencatat mutasi masuk.
7. **Penyesuaian stok.** Bila bahan pecah, rusak, kedaluwarsa, atau jumlah fisik berbeda dari sistem, Laboran mencatat penyesuaian beserta alasan. Sistem memperbarui stok dan mencatat mutasi masuk atau keluar.
8. **Peringatan.** Bila stok mencapai batas minimum, sistem menampilkan notifikasi kepada Kepala Lab.
9. **Laporan.** Kepala Lab melihat laporan mutasi per semester (stok awal, masuk, keluar, stok akhir per bahan).

### Status permintaan

```text
Diajukan ──► Disetujui ───────────┐
   │    ├──► Disetujui Sebagian ──┼──► Diserahkan
   │    └──► Ditolak              │
   └──► Dibatalkan (hanya dari Diajukan)
```

Data awal pada data master: Sarung Tangan Latex, Kertas Saring, Masker, Kertas Indikator pH, Kapas, Tisu, Aluminium Foil, dan Trash Bag.

## 7. Functional Requirements

Prioritas memakai metode MoSCoW. Kriteria penerimaan (*acceptance criteria*) disusun dari isi dokumen perencanaan dan perlu dikonfirmasi saat validasi dengan aktor.

### 7.1 Must Have

#### FR-01 — Login, logout, dan hak akses berdasarkan peran
**Aktor:** semua aktor

- Sebagai pengguna, saya dapat login dan logout agar akses sistem aman.
- Fitur yang tampil dan dapat diakses dibatasi sesuai peran (Dosen/Asisten, Laboran, Kepala Lab).
- Password tersimpan dalam bentuk hash (NFR-02).

#### FR-02 — Manajemen data master bahan dan penambahan stok
**Aktor:** Laboran

- Laboran dapat mengelola data master: nama, kategori (bahan atau alat), satuan, batas minimum, lokasi simpan.
- Laboran dapat mencatat stok masuk sebagai batch: jumlah, tanggal masuk, tanggal kedaluwarsa (opsional).
- Sistem membuat kode batch unik untuk setiap stok masuk dan mencatat mutasi masuk.

#### FR-03 — Pengajuan permintaan bahan (multi-item)
**Aktor:** Dosen atau Asisten

- Dosen/Asisten mengisi mata praktikum, tanggal praktikum, dan daftar alat/bahan beserta jumlah dalam satu pengajuan.
- Pengajuan diajukan paling lambat H-3 sebelum tanggal praktikum (aturan "maksimal H-3" pada dokumen sumber).
- Setelah dikirim, status menjadi Diajukan.

#### FR-04 — Lihat ketersediaan stok
**Aktor:** Dosen atau Asisten

- Dosen/Asisten dapat melihat ketersediaan stok per bahan (hanya lihat, tanpa ubah).

#### FR-05 — Penyerahan multi-item dan pemotongan stok otomatis
**Aktor:** Laboran

- Penyerahan hanya untuk pengajuan berstatus Disetujui atau Disetujui Sebagian.
- Sistem memilih batch dengan kedaluwarsa paling cepat (FEFO) dan tidak memakai batch yang sudah kedaluwarsa.
- Sistem menampilkan kode batch dan jumlah yang harus diambil.
- Setelah Laboran mengonfirmasi, sistem memotong stok, mencatat mutasi keluar, dan mengubah status menjadi Diserahkan.
- Stok tidak boleh negatif. Penyerahan yang melebihi stok ditolak (NFR-03).
- Setiap penyerahan mencatat pengguna, waktu, dan jumlah (NFR-07).

#### FR-06 — Peringatan stok menipis
**Aktor:** Kepala Laboratorium

- Sistem menampilkan peringatan bila stok ≤ batas minimum bahan.

#### FR-08 — Laporan mutasi barang per semester
**Aktor:** Kepala Laboratorium

- Laporan per bahan memuat stok awal, total masuk, total keluar, dan stok akhir untuk semester terpilih.

#### FR-09 — Status permintaan
**Aktor:** Dosen atau Asisten

- Dosen/Asisten dapat melihat status: Diajukan, Disetujui, Disetujui Sebagian, Ditolak, Diserahkan, Dibatalkan.

#### FR-15 — Verifikasi permintaan
**Aktor:** Laboran

- Laboran memverifikasi pengajuan berstatus Diajukan dengan mengisi jumlah disetujui per bahan.
- Laboran menetapkan status Disetujui, Disetujui Sebagian, atau Ditolak.
- Keterangan wajib diisi untuk Disetujui Sebagian dan Ditolak.

### 7.2 Should Have

#### FR-07 — Peringatan dan pengelompokan kedaluwarsa
**Aktor:** Laboran

- Sistem menampilkan peringatan untuk bahan yang kedaluwarsa dalam ≤ 30 hari.
- Daftar bahan dikelompokkan: sudah kedaluwarsa, mendekati kedaluwarsa, masih aman.

#### FR-12 — Pembatalan pengajuan
**Aktor:** Dosen atau Asisten

- Dosen/Asisten dapat membatalkan pengajuan selama statusnya Diajukan. Status berubah menjadi Dibatalkan.

#### FR-13 — Penyesuaian stok (kejadian tak terduga)
**Aktor:** Laboran

- Laboran dapat menambah atau mengurangi stok pada batch tertentu.
- Alasan wajib diisi.
- Sistem mencatat mutasi masuk atau keluar sesuai jenis penyesuaian.

### 7.3 Could Have

#### FR-10 — Riwayat permintaan
**Aktor:** Dosen atau Asisten

- Dosen/Asisten dapat melihat riwayat pengajuan yang pernah dibuat.

#### FR-11 — Ekspor laporan ke PDF/Excel
**Aktor:** Kepala Laboratorium

- Laporan mutasi dapat diekspor ke format PDF dan Excel.

#### FR-14 — Pengembalian bahan tidak terpakai
**Aktor:** Laboran

- Laboran mencatat pengembalian. Sistem mengembalikan jumlah ke batch asal dan mencatat mutasi masuk.

### 7.4 Won't Have (iterasi ini)

Notifikasi WhatsApp/email, aplikasi mobile native, pengadaan/pembelian online, integrasi sistem akademik/keuangan, SDS digital, penjadwalan praktikum, dan peminjaman alat.

## 8. Matriks Prioritas dan Peran

| ID | Fitur | Aktor | Prioritas |
| --- | --- | --- | --- |
| FR-01 | Login, logout, hak akses peran | Semua | Must |
| FR-02 | Data master bahan dan stok masuk (batch) | Laboran | Must |
| FR-03 | Pengajuan permintaan multi-item | Dosen/Asisten | Must |
| FR-04 | Lihat ketersediaan stok | Dosen/Asisten | Must |
| FR-05 | Penyerahan multi-item dan potong stok (FEFO) | Laboran | Must |
| FR-06 | Peringatan stok menipis | Kepala Lab | Must |
| FR-08 | Laporan mutasi per semester | Kepala Lab | Must |
| FR-09 | Status permintaan | Dosen/Asisten | Must |
| FR-15 | Verifikasi permintaan | Laboran | Must |
| FR-07 | Peringatan dan pengelompokan kedaluwarsa | Laboran | Should |
| FR-12 | Pembatalan pengajuan | Dosen/Asisten | Should |
| FR-13 | Penyesuaian stok tak terduga | Laboran | Should |
| FR-10 | Riwayat permintaan | Dosen/Asisten | Could |
| FR-11 | Ekspor laporan PDF/Excel | Kepala Lab | Could |
| FR-14 | Pengembalian bahan tidak terpakai | Laboran | Could |

Komposisi: 9 Must (60%), 3 Should (20%), 3 Could (20%) dari 15 FR. Fitur Must tidak dikurangi. Should dan Could dikerjakan sesuai sisa waktu implementasi.

## 9. Non-Functional Requirements

| ID | Kategori | Kebutuhan | Cara pengukuran |
| --- | --- | --- | --- |
| NFR-01 | Performa | Halaman utama dimuat ≤ 3 detik pada jaringan kampus | Chrome DevTools (tab Network), rata-rata 5 kali pemuatan |
| NFR-02 | Keamanan | Password ter-hash dan akses fitur dibatasi sesuai peran (mengikuti OWASP Password Storage Cheat Sheet) | Periksa tabel pengguna dan uji akses tiap peran |
| NFR-03 | Integritas data | Stok tidak boleh negatif dan setiap perubahan stok tercatat di database | Penyerahan melebihi stok ditolak; mutasi cocok dengan stok |
| NFR-04 | Usability | Laboran mencatat satu penyerahan multi-item dalam ≤ 5 langkah | Uji tugas bersama perwakilan Laboran, hitung langkah dari menu hingga konfirmasi |
| NFR-05 | Kompatibilitas | Berjalan di Chrome, Edge, Firefox dengan tampilan responsif | Uji manual alur utama di tiga browser, layar desktop dan kecil |
| NFR-06 | Akurasi satuan | Satu satuan baku per bahan; input satuan yang tidak sesuai ditolak | Input satuan berbeda dari satuan baku harus ditolak |
| NFR-07 | Keterlacakan | Setiap penyerahan mencatat pengguna, waktu, dan jumlah | Tiap catatan penyerahan memuat ketiga data tersebut |

Acuan mutu: ISO/IEC 25010. Batas 3 detik dan 5 langkah adalah target tim.

## 10. Aturan Bisnis Utama

| Kode | Aturan |
| --- | --- |
| BR-01 | Pengajuan dibuat paling lambat H-3 sebelum tanggal praktikum. |
| BR-02 | Pembatalan hanya boleh saat status Diajukan. |
| BR-03 | Keterangan wajib saat status Disetujui Sebagian dan Ditolak. |
| BR-04 | Penyerahan hanya untuk pengajuan berstatus Disetujui atau Disetujui Sebagian. |
| BR-05 | Pemotongan stok memakai FEFO dan tidak memakai batch kedaluwarsa. |
| BR-06 | Stok tidak boleh negatif. |
| BR-07 | Setiap stok masuk membentuk batch dengan kode batch unik. |
| BR-08 | Setiap bahan memiliki satu satuan baku. |
| BR-09 | Peringatan stok menipis aktif saat stok ≤ batas minimum. |
| BR-10 | Peringatan kedaluwarsa aktif untuk batch dengan sisa masa ≤ 30 hari. |
| BR-11 | Penyesuaian stok wajib menyertakan alasan. |
| BR-12 | Pengembalian dicatat ke batch asal dan menjadi mutasi masuk. |

## 11. Model Data Tingkat Tinggi

Rancangan detail (ERD) disusun pada Tahap 3. Entitas yang sudah teridentifikasi:

| Entitas | Atribut utama |
| --- | --- |
| Pengguna | nama, kredensial (ter-hash), peran |
| Bahan (master) | nama, kategori, satuan baku, batas minimum, lokasi simpan |
| Batch stok | kode batch, bahan, jumlah, tanggal masuk, tanggal kedaluwarsa (opsional) |
| Permintaan | pemohon, mata praktikum, tanggal praktikum, status, keterangan |
| Detail permintaan | bahan, jumlah diminta, jumlah disetujui |
| Mutasi stok | batch, jenis (masuk/keluar), jumlah, alasan/sumber, pengguna, waktu |

## 12. Jadwal Proyek

| Tahap | Nama | Periode | Output utama |
| --- | --- | --- | --- |
| 1 | Planning & Requirement Analysis | 7–14 Nov 2026 | Project Charter, PIC, aktor, FR/NFR, MoSCoW |
| 2 | Pemodelan Proses | 15–18 Nov 2026 | BPMN as-is dan to-be, Activity Diagram |
| 3 | Desain Sistem | 19–23 Nov 2026 | Use case, ERD, rancangan basis data, wireframe/mockup |
| 4 | Implementasi | 24 Nov–5 Des 2026 | Aplikasi backend dan frontend (Must dan Should) |
| 5 | Pengujian | 6–10 Des 2026 | Rencana dan hasil uji, perbaikan bug |
| 6 | Deployment & Dokumentasi | 11–13 Des 2026 | Sistem ter-deploy, dokumentasi dan laporan akhir |

### Pembagian peran (PIC)

| Nama | Peran | Tanggung jawab utama |
| --- | --- | --- |
| Ammar Qussoyyi Akmal | Project Manager | Koordinasi, Project Charter, elisitasi, FR/NFR, MoSCoW, timeline, progress report |
| Ahmad Zuhdi Filanda | Backend | Kebutuhan data dan aturan bisnis stok, basis data, API, logika backend (potong stok otomatis, peringatan stok, laporan mutasi) |
| Ayesah Lutfiah Maharani | Frontend | Kebutuhan antarmuka tiap aktor, UI/UX, pengembangan antarmuka dan integrasi API |

## 13. Risiko dan Mitigasi

| No. | Risiko | Dampak | Mitigasi |
| --- | --- | --- | --- |
| 1 | Scope creep (peminjaman alat, pengadaan online, notifikasi WhatsApp) | Jadwal tidak cukup bila scope melebar | Out-of-Scope ditegaskan; permintaan baru dicatat PM dan dinilai dengan kriteria MoSCoW |
| 2 | Penggalian kebutuhan terbatas (baru diskusi tim, belum langsung dengan aktor) | Kebutuhan tidak sesuai praktik | Validasi ke perwakilan aktor di Tahap 2 lewat tinjauan BPMN to-be; revisi FR/NFR bila ada selisih |
| 3 | Karakteristik bahan kimia kompleks (satuan beragam, kedaluwarsa, klasifikasi bahaya) | Model data dan aturan stok rawan salah | Satu satuan baku per bahan (NFR-06); rancang data master lengkap sejak Tahap 3 |
| 4 | Jadwal tim bentrok dengan kuliah dan tugas lain | Pengerjaan paralel terganggu | Checkpoint mingguan, pembagian tugas jelas, buffer pada 12 Des |
| 5 | Waktu implementasi singkat | Fitur tidak selesai semua | Kerjakan Must dahulu, lalu Should; Could bila ada sisa waktu |

## 14. Asumsi dan Ketergantungan

- Pengguna mengakses sistem lewat browser modern (Chrome, Edge, Firefox) pada jaringan kampus.
- Data tanggal praktikum diisi manual oleh Dosen/Asisten karena sistem tidak mengelola jadwal.
- Kebutuhan masih bersumber dari diskusi tim dan analisis deskripsi masalah, dan akan divalidasi dengan aktor pada Tahap 2.
- Aturan bisnis stok untuk bahan kimia (satuan, kedaluwarsa) masih dirinci oleh Backend (target 22 Nov).
- Alur pengguna tiap aktor masih dirinci oleh Frontend (target 22 Nov).
