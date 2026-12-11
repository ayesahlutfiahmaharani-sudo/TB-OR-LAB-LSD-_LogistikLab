# Rencana Revisi Implementasi Tahap 8: Kesesuaian OpenAPI dan Integrasi Frontend

**Tanggal**: 2026-12-11 | **Acuan**: `backend/README.md`, `docs/api/openapi.yaml`, `docs/perencanaan/PRD_LogistikLab.md`, `docs/perencanaan/KONTEKS-PROJECT.md`

## Ringkasan

Sesuai keputusan peninjauan, cakupan implementasi dibatasi pada operasi dan perilaku **Must**. OpenAPI tetap menjadi sumber kebenaran untuk path, method, parameter, payload, role, status HTTP, dan bentuk response; fitur yang diprioritaskan Should/Could tidak akan dikerjakan pada tahap ini.

OpenAPI memiliki **29 operasi**. Inventaris route awal menemukan 23 operasi tampak terdaftar; dari sana terdapat **22 operasi Must** yang terdaftar, sedangkan satu operasi Should yang juga sudah terdaftar adalah pembatalan pengajuan. Ketujuh operasi non-Must yang tidak masuk cakupan:

- Should: `POST /api/v1/pengajuan/{id_pengajuan}/batal`, `GET/POST /api/v1/penyesuaian-stok`, `GET /api/v1/peringatan/kedaluwarsa`.
- Could: `GET/POST /api/v1/pengembalian`, `GET /api/v1/laporan/mutasi/export`.

Daftar pengajuan dan batch memiliki requirement Must serta Should/Could campuran; hanya perilaku Must yang menjadi kriteria tahap ini. Folder `frontend/` tidak memiliki file yang terdaftar di Git. Integrasi UI sesungguhnya belum dapat dieksekusi sampai source frontend tersedia. Pengujian kontrak HTTP backend dipisahkan dari verifikasi UI yang bergantung pada frontend.

**Batas cakupan:** operasi Should/Could yang dikecualikan tetap dicatat sebagai backlog dan bukan dianggap selesai. Kontrak OpenAPI tidak diubah hanya untuk menyamarkan fitur yang belum diimplementasikan.

## Konteks Teknis

- **Bahasa/runtime**: JavaScript ES modules, Node.js.
- **Dependensi**: Express 5, mysql2, Zod, JWT, Vitest, dan Supertest; package export tambahan hanya jika dibutuhkan dan disetujui melalui perubahan dependency.
- **Penyimpanan**: MySQL/MariaDB; tabel untuk pengembalian dan pencatatan stok tersedia di `backend/database/migrations/schema.sql`.
- **Lapisan**: `routes` → `controllers` → `services`; aturan stok/transaksi berada di service.
- **Kontrak**: `docs/api/openapi.yaml`; base path `/api/v1`, autentikasi Bearer, dan respons JSON sukses/error.
- **Validasi**: Vitest + Supertest untuk contract/API integration tests; pengujian frontend-browser menunggu source frontend.

## Pemeriksaan Prinsip

- **OpenAPI sebagai kontrak**: lulus. Jangan mengubah kontrak hanya agar implementasi lama tampak sesuai; setiap penyimpangan kontrak harus ditinjau sebelum perubahan OpenAPI.
- **Batas tanggung jawab**: lulus. Route/controller mengurus HTTP dan validasi; service menjalankan aturan bisnis; migration hanya ditambahkan bila pemeriksaan schema membuktikan perlu.
- **Integritas stok**: lulus dengan syarat operasi Must yang mengubah stok mempertahankan transaksi, stok tidak negatif, dan pencatatan mutasi yang konsisten.
- **Role dan keamanan**: setiap operasi harus diuji untuk role yang diizinkan, 401/403, validasi input, dan tidak membocorkan kredensial.
- **Integrasi frontend**: tertahan. Tidak ada source frontend yang dapat diperiksa atau dijalankan pada workspace saat rencana dibuat.

## Pedoman yang Diterapkan

Tidak ada pedoman framework-migration yang relevan. Rencana mengikuti pola repository: Zod, middleware auth/role, query terparameterisasi, pemisahan route/controller/service, Supertest/Vitest, dan migrasi SQL berversi.

## Langkah Implementasi

### Langkah 1: [Cross-cutting] Audit operasi dan perilaku Must

- **Requirements**: REQ-FR-01, REQ-FR-02, REQ-FR-03, REQ-FR-04, REQ-FR-05, REQ-FR-06, REQ-FR-08, REQ-FR-09, REQ-FR-15, REQ-NFR-02, REQ-NFR-03, REQ-NFR-07, REQ-BR-05, REQ-BR-06, REQ-BR-09.
- **Design inputs**: seluruh `paths`, `components/schemas`, `components/responses`, dan security definition dalam `docs/api/openapi.yaml`; route, controller, service, middleware, dan tes dalam `backend/src/` serta `backend/tests/`.
- **Description**: buat matriks 22 operasi Must terhadap route yang ter-mount, role, request schema, response schema/status, dan test yang ada. Verifikasi kasus sukses, input invalid, tidak ditemukan, konflik stok/status, auth, role, pagination, format tanggal/numeric, dan response. Perilaku opsional Should/Could pada endpoint campuran tidak menjadi acceptance criteria tahap ini. Catat operasi non-Must terpisah sebagai backlog.

### Langkah 2: [Cross-cutting] Perbaiki kesenjangan kontrak pada operasi Must

- **Requirements**: REQ-FR-01, REQ-FR-02, REQ-FR-03, REQ-FR-04, REQ-FR-05, REQ-FR-06, REQ-FR-08, REQ-FR-09, REQ-FR-15, REQ-NFR-02, REQ-NFR-03, REQ-NFR-07, REQ-BR-05, REQ-BR-06, REQ-BR-09.
- **Design inputs**: operasi Must di OpenAPI, route/controller/service yang sudah ada, aturan bisnis pada `backend/README.md` dan PRD.
- **Description**: perbaiki hanya penyimpangan Must yang ditemukan pada audit, termasuk role, validasi, error mapping, status code, response envelope/field, dan transaksi penyerahan FEFO. Dokumentasikan respons 400/422 yang memang sudah dihasilkan implementasi tetapi belum tercantum di OpenAPI; jangan mengubah perilaku runtime tanpa bukti ketidaksesuaian. Jangan menambah operasi atau perilaku Should/Could yang dikecualikan.

### Langkah 3: [Cross-cutting] Tambahkan contract test untuk operasi Must

- **Requirements**: seluruh REQ Must pada Langkah 1 dan 2.
- **Design inputs**: matriks operasi Must, tes Vitest/Supertest yang sudah ada, dan `docs/api/openapi.yaml`.
- **Description**: lengkapi tes terarah agar setiap operasi Must memiliki coverage method/path, role, status HTTP, response envelope/schema, dan error path penting. Sertakan regresi FEFO, stok non-negatif, mutasi, auth, serta verifikasi laporan semester. Jangan menjadikan pengembalian, penyesuaian, peringatan kedaluwarsa, pembatalan, atau ekspor sebagai acceptance criteria.

### Langkah 4: [Cross-cutting] Uji integrasi Must dengan frontend

- **Requirements**: REQ-FR-01, REQ-FR-02, REQ-FR-03, REQ-FR-04, REQ-FR-05, REQ-FR-06, REQ-FR-08, REQ-FR-09, REQ-FR-15, REQ-NFR-01, REQ-NFR-04, REQ-NFR-05.
- **Design inputs**: frontend yang terintegrasi dengan endpoint API, konfigurasi base URL/CORS, OpenAPI, dan skenario pengguna PRD.
- **Description**: setelah source frontend tersedia, cocokkan pemanggilan API Must, header Bearer, query/body, penanganan status/error, pagination, dan alur pengajuan-verifikasi-penyerahan dengan kontrak. Catat gap UI; jangan mengklaim integrasi selesai hanya dari Supertest.
- **Prasyarat**: source frontend belum ada di workspace; langkah ini belum dapat dimulai sampai lokasi/source frontend disediakan.

## Struktur yang Ditargetkan

```text
backend/src/
  app.js
  routes/                           # audit/perbaiki route Must yang ada
  controllers/                      # audit/perbaiki response dan validasi Must
  services/                         # audit/perbaiki aturan bisnis Must
backend/tests/
  *.test.js                         # perluas tes kontrak/regresi Must
frontend/                            # saat source tersedia
```

Tidak ada route, schema, atau dependency baru yang direncanakan sebelum audit menemukan gap Must; daftar ini berfokus pada file yang ada dan frontend yang belum tersedia.

## Strategi Pengujian

- **appType**: REST API dan frontend web (source frontend belum tersedia).
- **Critical user journeys**:
  1. Pengguna login/logout dan mengakses fitur sesuai role.
  2. Pengguna melihat stok/batch dan membuat pengajuan dengan validasi yang benar.
  3. Laboran memverifikasi permintaan dan menyerahkan stok dengan FEFO tanpa stok negatif.
  4. Kepala lab/laboran melihat peringatan stok minimum dan laporan mutasi yang benar.
  5. Pengguna UI menjalankan alur Must di atas dengan payload, status, dan response sesuai OpenAPI.
- **primaryValidationStack**: Vitest + Supertest untuk API; runner/browser test yang sudah digunakan proyek frontend setelah source tersedia.
- **fallbackMatrix**:
  - `infra-tier`: MySQL test jika tersedia → mock pool untuk route/service tests. Gap: mock tidak membuktikan semantik SQL, transaksi, atau format tanggal MySQL.
  - `browser-tier`: browser integration dengan frontend yang tersedia → contract tests HTTP di backend. Gap: fallback tidak membuktikan wiring UI, UX, atau unduhan file di browser.
- **Environment requirements**: Node.js/npm, MySQL/MariaDB untuk pengujian transaksi nyata, serta source frontend dan konfigurasi lokalnya untuk pengujian browser.
- **knownGaps**: frontend belum ada; tes API tidak dapat menggantikan tes browser.
- **Test data strategy**: fixture terisolasi untuk tiga role, beberapa batch (aman/mendekati/sudah kedaluwarsa), penyerahan sebagian/penuh, dan mutasi terkait; rollback/cleanup setelah tes database.
- **Acceptance criteria**: semua 22 operasi Must cocok dengan OpenAPI; response sukses/error, role, parameter, payload, dan pagination sesuai; tidak ada stok negatif atau mutasi yatim; tes backend lulus; pengujian browser baru dinyatakan lulus setelah frontend tersedia. Operasi Should/Could dilaporkan sebagai di luar cakupan.
- **Validation review expectations**: tinjau matriks operasi Must, perilaku Must pada operasi yang memiliki prioritas campuran, perubahan schema/dependency bila ada, integritas stok, hasil tes backend, dan bukti pengujian UI secara terpisah.

## Tahapan dan Task

### Fase 1: Inventaris dan audit kontrak

- [x] T001 [Cross-cutting] [Plan:1.1] Catat 22 operasi Must dari `docs/api/openapi.yaml` beserta role, parameter, request/response schema, dan status HTTP; cocokkan dengan route yang dimount di `backend/src/app.js` dan tes dalam `backend/tests/`, serta tandai tujuh operasi Should/Could sebagai di luar cakupan.

### Fase 2: Menutup gap kontrak Must

- [x] T002 [Cross-cutting] [Plan:2.1] Perbaiki penyimpangan kontrak Must yang ditemukan; OpenAPI kini mendokumentasikan response 400/422 yang memang dihasilkan backend dan response sukses logout, tanpa menambah perilaku Should/Could.

### Fase 3: Tes kesesuaian operasi Must

- [x] T003 [Cross-cutting] [Plan:3.1] Tambahkan/luaskan contract tests untuk 22 operasi Must: method/path, role, status HTTP, response envelope/schema, query/body, dan error path yang relevan.
- [x] T004 [Cross-cutting] [Plan:3.1] Uji regresi FEFO, auth/role, stok non-negatif, mutasi, dan laporan; jalankan `npm test` dari `backend/` (tes MySQL hanya dijalankan bila database terisolasi tersedia).

### Fase 4: Uji integrasi frontend (prasyarat source)

- [ ] T005 [Cross-cutting] [Plan:4.1] (Tertahan: source frontend belum tersedia.) Setelah source frontend tersedia, verifikasi pemanggilan API Must, auth, error/loading state, dan alur pengajuan-verifikasi-penyerahan melalui runner frontend/browser yang sudah ada.

## Requirement Mapping

| REQ ID | Deskripsi | Plan Items | Implementation Evidence |
|--------|-------------|------------|------------------------|
| REQ-FR-01 | Login/logout dan hak akses role | 1.1, 2.1, 3.1, 4.1 | `authRoutes.js`, middleware auth/role, route tests dan UI |
| REQ-FR-02 | Bahan dan penambahan stok batch | 1.1, 2.1, 3.1, 4.1 | route/controller bahan dan batch, contract tests |
| REQ-FR-03 | Pengajuan permintaan multi-item | 1.1, 2.1, 3.1, 4.1 | `pengajuanRoutes.js`, alur UI dan API tests |
| REQ-FR-04 | Lihat ketersediaan stok | 1.1, 2.1, 3.1, 4.1 | route bahan/batch, response tests |
| REQ-FR-05 | Penyerahan FEFO dan pemotongan stok | 1.1, 2.1, 3.1, 4.1 | `pengajuanRoutes.js`, `penyerahanRoutes.js`, transaksi tests |
| REQ-FR-06 | Peringatan stok menipis | 1.1, 2.1, 3.1, 4.1 | `peringatanRoutes.js`, `peringatan.test.js`, UI alert |
| REQ-FR-08 | Laporan mutasi per semester | 1.1, 2.1, 3.1, 4.1 | `laporanRoutes.js`, `laporanService.js`, report tests/UI |
| REQ-FR-09 | Status permintaan | 1.1, 2.1, 3.1, 4.1 | `pengajuanRoutes.js`, contract and UI tests |
| REQ-FR-15 | Verifikasi permintaan | 1.1, 2.1, 3.1, 4.1 | `pengajuanRoutes.js`, status/error and UI tests |
| REQ-NFR-02 | Keamanan password dan role | 1.1, 2.1, 3.1, 4.1 | auth/role middleware, unauthorized/forbidden tests |
| REQ-NFR-03 | Integritas stok dan pencatatan mutasi | 1.1, 2.1, 3.1 | services, migrations bila diperlukan, transaction tests |
| REQ-NFR-07 | Keterlacakan pengguna/waktu/jumlah | 1.1, 2.1, 3.1 | response mappers, penyerahan/mutasi tests |
| REQ-BR-05 | Penyerahan FEFO tanpa batch kedaluwarsa | 1.1, 2.1, 3.1 | route/service yang ada, regression tests |
| REQ-BR-06 | Stok tidak boleh negatif | 1.1, 2.1, 3.1 | stok dan transaksi tests |
| REQ-BR-09 | Peringatan saat stok <= batas minimum | 1.1, 2.1, 3.1 | low-stock route/service regression tests |

## Catatan untuk Persetujuan

1. Cakupan Should/Could telah dikeluarkan sesuai keputusan review; tujuh operasi tersebut tidak dianggap selesai oleh tahap ini.
2. Source frontend belum tersedia di workspace. Pengujian integrasi browser tetap tertahan sampai lokasi/source frontend disediakan; tes Supertest hanya membuktikan kontrak backend.
3. Implementasi tahap ini menyelaraskan dokumentasi OpenAPI dan tes; route logic, dependency, serta schema database tidak diubah.

## Status Implementasi

- T001–T004 selesai: audit operasi Must, penyelarasan deklarasi response OpenAPI, tes kontrak/regresi, dan suite backend.
- Validasi backend: `npm --prefix backend test` — 9 test files dan 87 tes lulus.
- OpenAPI tervalidasi sebagai YAML tanpa key duplikat; seluruh 22 operasi Must memiliki response sukses dengan schema/content dan referensi response yang terdefinisi.
- Tes MySQL tidak dijalankan karena database target belum diverifikasi sebagai database test terisolasi.
- T005 tertahan: source frontend belum tersedia; integrasi browser belum dapat dilakukan.
