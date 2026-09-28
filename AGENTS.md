# SaveBite backend

Baca dan ikuti `../AGENTS.md` sebelum bekerja, khususnya aturan snapshot wajib sebelum commit. Parent tidak boleh diinisialisasi sebagai repo Git.

Commit hanya dengan izin pengguna dan melalui:

```bash
python3 ../scripts/commit-with-snapshot.py be -m "pesan commit"
```

Snapshot dan manifest berada di `../snapshots/be/`, bukan di repo ini.

## Kontrak dan milestone

- `openapi.yaml` di repo ini adalah sumber utama FE–BE. Sebelum mengubah API, baca `../docs/tech-lead-plan.md` dan `../docs/progress.md`. Perbarui kontrak terlebih dahulu jika request/response/error berubah dan sinkronkan salinan byte-identik ke `../docs/openapi.yaml`.
- Pertahankan label `x-implementation-status` yang jujur. Jangan menandai implemented hanya karena schema/type sudah dibuat; harus ada handler dan evidence runtime terkait.
- Session, kepemilikan resource, transaksi stok, retry idempotent dan pickup/withdrawal harus mengikuti kontrak. Jangan mempercayai role/buyerUserId/harga/status dari input publik.
- Launch cepat: unit test semua function tidak wajib. Jalankan pemeriksaan targeted untuk risiko auth/stok/transaksi dan verifikasi milestone sesuai parent; jangan membuat dependency test berlebihan.

## Struktur Prisma wajib

- Gunakan satu file per entity/model di `prisma/models/<entity>.prisma`, dengan nama file lowercase kebab-case. Jangan menggabungkan beberapa model ke satu file.
- `prisma/schema.prisma` hanya berisi generator dan datasource. `prisma.config.ts` menunjuk direktori `prisma` agar semua file schema dimuat.
- Enum khusus satu entity boleh berada di file entity tersebut. Enum lintas entity ditempatkan di `prisma/enums/`, satu enum per file.
- Pertahankan migrasi di `prisma/migrations/` dan output client di `src/generated/prisma`. Pemisahan file tanpa perubahan model tidak memerlukan migrasi baru.
- Ikuti aturan snapshot sebelum setiap commit; perubahan struktur schema tidak mengecualikan aturan tersebut.
