# Tahap 8.1 - Validasi Akhir Should/Could

Tanggal: 2026-12-11

## Validasi Selesai

- Build backend: `npm run build` lulus.
- Suite backend: 11 test file dan 120 test lulus.
- Endpoint contract FR-07, FR-10, FR-12, FR-13, dan FR-14 ter-cover oleh Supertest.
- Endpoint FR-11 ter-cover untuk PDF/XLSX, role, parameter, dan content type.
- Struktur endpoint cocok dengan path dan method pada OpenAPI.

## Cakupan Respons

- 200: daftar dan laporan.
- 201: penyesuaian dan pengembalian.
- 401: autentikasi tanpa token.
- 403: role atau kepemilikan tidak sah.
- 404: pengajuan, batch, atau detail penyerahan tidak ditemukan.
- 409: pembatalan pengajuan pada status tidak `diajukan`.
- 422: payload/filter/stok negatif/total pengembalian berlebihan.

## Uji Integrasi MySQL Nyata

- Database terisolasi `logistiklab_test` dibuat dari `backend/database/migrations/schema.sql`; migration tidak dijalankan pada database pengembangan `logistiklab`.
- `npm run test:integration`: 2 file dan 9 tes lulus.
- Penyerahan: konkurensi (satu berhasil, satu 409), alokasi FEFO, dan rollback transaksi.
- Penyesuaian stok: mutasi masuk/keluar sesuai perubahan, pengurangan bersamaan tidak membuat stok negatif, dan rollback saat insert mutasi gagal.
- Pengembalian: stok kembali ke batch asal, jumlah pengembalian bersamaan dibatasi jumlah penyerahan, dan rollback saat insert mutasi gagal.
- Fixture serta trigger uji terverifikasi dibersihkan setelah tes.
- Database `logistiklab` yang sedang dipakai masih memakai enum sumber mutasi lama. Migration `003_mutasi_source_openapi_alignment.sql` belum dijalankan di database tersebut; jalankan migration terpisah sebelum menguji penyesuaian di database pengembangan.
