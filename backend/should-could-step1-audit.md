# Should/Could API Contract Audit

Tanggal: 2026-12-11

## Referensi

- `docs/perencanaan/PRD_LogistikLab.md`
- `docs/perencanaan/KONTEKS-PROJECT.md`
- `docs/api/openapi.yaml`
- `backend/README.md`

## Hasil Audit

| FR | Endpoint kontrak | Implementasi saat audit | Keputusan langkah 1.1 |
|---|---|---|---|
| FR-07 | `GET /api/v1/peringatan/kedaluwarsa` | Tidak memiliki route/controller/service | Gap dicatat; schema grup tersedia pada OpenAPI. |
| FR-10 | `GET /api/v1/pengajuan` | Route dan ownership parsial tersedia | Schema query/status sudah ada dan perlu pengujian riwayat. |
| FR-11 | `GET /api/v1/laporan/mutasi/export` | Tidak memiliki route | Ditambahkan `laporanExportQuerySchema` untuk periode dan format. |
| FR-12 | `POST /api/v1/pengajuan/{id_pengajuan}/batal` | Route tersedia | Gap selanjutnya: penguatan test ownership/status. |
| FR-13 | `GET/POST /api/v1/penyesuaian-stok` | Tidak memiliki route/service | Ditambahkan schema daftar dan payload penyesuaian. |
| FR-14 | `GET/POST /api/v1/pengembalian` | Tidak memiliki route/service | Ditambahkan schema daftar dan payload pengembalian. |

## Baseline Kontrak

- Respons sukses memakai `{ status: "success", data: ..., meta?: ... }`.
- Respons error memakai `{ status: "error", message: "...", errors?: ... }`.
- Error validasi Zod dikembalikan sebagai HTTP 422.
- Pagination memakai `page` minimum 1, `limit` minimum 1 dan maksimum 100.
- FR-13 memakai `id_batch`, `jenis=tambah|kurang`, `jumlah>0`, dan alasan 3-100 karakter.
- FR-14 memakai item `id_detail_penyerahan` positif dan `jumlah_sisa>0`.
- FR-11 membatasi format ekspor pada `pdf|xlsx`.

## Status

Langkah 1.1 selesai sebagai fase kontrak dan audit. Implementasi endpoint FR-07, FR-11, FR-13, dan FR-14 belum dimasukkan pada langkah ini.
