# Research: Penyerahan FEFO

## Unknown 1: Penyelarasan sumber mutasi dengan OpenAPI

- **Decision**: Gunakan enum OpenAPI (`batch_baru`, `penyerahan`, `pengembalian`, `penyesuaian`) sebagai sumber mutasi database. Migration 003 memetakan `stok_masuk` menjadi `batch_baru` dan `kelola_stok` menjadi `penyesuaian`; code pencatatan batch dan data seeder menggunakan nilai kontrak yang sama.
- **Rationale**: README menetapkan OpenAPI sebagai kontrak integrasi frontend, sementara schema dan seed lama menggunakan `stok_masuk` serta `kelola_stok`. Memperbarui penyimpanan agar mengikuti kontrak mencegah kebutuhan pemetaan berbeda untuk tiap endpoint.
- **Alternatives considered**:
  - Mempertahankan enum legacy di database dan memetakan ke OpenAPI di setiap query: ditolak karena menambah logika translasi berulang.
  - Menambahkan enum API dan legacy sekaligus secara permanen: ditolak karena membuat penyimpanan memiliki dua nama untuk arti yang sama.
