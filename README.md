# SoreSaji backend

## Katalog M1 dan data demo development

`GET /api/v1/offers?limit=20&cursor=...` mengembalikan `{data,meta:{nextCursor}}`, urut `pickupEndAt ASC, id ASC`. Gunakan cursor dari respons tanpa mengubahnya. `GET /api/v1/offers/:offerId` hanya menampilkan penawaran aktif; penawaran future/expired/stok nol/draf menghasilkan `404 OFFER_NOT_AVAILABLE`. Waktu API UTC, harga integer IDR; respons katalog memakai `Cache-Control: no-store`.

Migrasi additive `20260926000000_offer_catalog_fields` menambah kolom nullable `allergenInfo` dan `imageUrl`, tanpa mengubah migrasi awal. Jalankan migrasi development yang sudah dikonfigurasi: `npm run db:deploy`.

Seed opsional hanya untuk development lokal:

```bash
NODE_ENV=development ALLOW_DEMO_SEED=true npm run db:seed:development
```

Gunakan `DATABASE_URL` lokal dari environment (host localhost/127.0.0.1/mysql, database soresaji sesuai `.env.example`/Compose, atau sore_saji/sore_saji_dev/sore_saji_test). Seed menolak production dan target lain, tidak dijalankan oleh startup/migrasi. ID demo tetap, sehingga pengulangan memperbarui enam offer DEMO dengan jadwal relatif waktu saat seed dijalankan tanpa menghapus data lain: tiga aktif, satu future, satu expired, satu stok habis. Pengulangan akan mengembalikan stok demo; jangan gunakan untuk data operasional.

API Express 5 + TypeScript + Prisma ORM 7 + MySQL 8.4. Ini fondasi, bukan aplikasi marketplace lengkap. Modul contoh `offers` sudah memisahkan route, service, dan repository. Hanya penawaran yang berstatus `PUBLISHED`, stoknya masih ada, jendela ambilnya sedang berlaku, dan telah dikonfirmasi layak konsumsi yang dapat muncul di daftar. Paket `@prisma/adapter-mariadb` adalah adapter resmi Prisma 7 untuk MySQL/MariaDB.

## Struktur

```text
prisma/schema.prisma    generator dan datasource
prisma/models/          satu file per entity/model
prisma/migrations/      migrasi database
src/config/             validasi environment
src/lib/                koneksi Prisma
src/middleware/         404 dan penanganan error
src/modules/offers/     route → service → repository
src/app.ts              perakitan middleware dan route
src/server.ts           entry point dan graceful shutdown
```

Pemisahan ini memungkinkan business rule diuji tanpa database. Tidak ada controller terpisah karena handler route masih sangat kecil; pecah saat kompleksitasnya memang bertambah.

## Jalankan lokal

Gunakan Node.js 24 LTS, npm, Docker, dan Docker Compose.

```bash
cp .env.example .env
docker compose up -d db
npm install
npm run db:generate
npm run db:deploy
npm run dev
```

`GET http://localhost:4000/health` memeriksa proses API. `GET http://localhost:4000/api/v1/offers?limit=20` mengambil penawaran aktif; hasil awalnya `[]` sampai ada data restoran dan penawaran. `npm test`, `npm run typecheck`, dan `npm run build` tersedia.

## Aturan penting

- Harga disimpan sebagai **rupiah bulat**, bukan pecahan floating-point.
- Aplikasi memperlakukan waktu sebagai UTC; UI menampilkan waktu sesuai zona pengguna. Kolom MySQL `DATETIME(3)` tidak menyimpan informasi zona waktu.
- Endpoint daftar tidak menganggap makanan kedaluwarsa sebagai penawaran. Verifikasi keamanan pangan dan alur publikasi oleh mitra masih perlu dirancang serta diuji lapangan.
- Migrasi awal tersimpan di `prisma/migrations/`. Untuk perubahan schema berikutnya, jalankan `npm run db:migrate -- --name nama_perubahan` lalu commit hasil migrasi.
- Belum ada autentikasi, penulisan penawaran, reservasi stok, atau pembayaran. Fitur tersebut jangan dianggap sudah jadi.
- Nilai password dalam `compose.yaml` dan `.env.example` hanya untuk pengembangan lokal. Ganti sebelum deployment.
