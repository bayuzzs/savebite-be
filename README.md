# SoreSaji backend

## Reservasi dan pengambilan M3

Jalankan `npm run env:setup:development` sebelum startup development untuk memastikan kunci pickup tersimpan, lalu `npm run db:deploy`. Server menolak startup tanpa `PICKUP_ENCRYPTION_KEY` 32-byte hex; simpan kunci yang sama untuk restart. Mengganti/hilangnya kunci membuat pickup code lama tidak dapat dibaca/diverifikasi. Production menggunakan secret manager dan backup kunci terpisah dari database.

Pembeli memakai `POST /api/v1/reservations` dengan `{offerId,quantity}` (1–20), header `Idempotency-Key` UUID per intent, cookie dan Origin. Sukses baru 201, replay key/payload sama 200 meskipun offer kemudian habis/expired; key/payload berbeda 409 IDEMPOTENCY_CONFLICT. Harga, judul, restoran/alamat dan deadline merupakan snapshot. Stok conditional-decrement dan insert reservasi dalam satu transaksi; konflik key melakukan rollback sebelum membaca reservasi pemenang. Tidak ada pembatalan mandiri atau restock saat no-show.

`GET /api/v1/reservations` dan `/:reservationId` hanya untuk pemilik BUYER; cursor urut reservedAt DESC/id DESC. Pickup code delapan karakter random kriptografis, ciphertext AES-256-GCM dengan AAD reservationId, hash HMAC-SHA256 dan pemeriksaan constant-time. Code muncul hanya pada respons pembeli untuk RESERVED yang belum melewati deadline; status terminal mengirim null. API merchant selalu menghilangkan code/hash/ciphertext/email dari payload.

Mitra memakai `GET /api/v1/merchant/reservations` (filter restaurantId/status, cursor) dan `POST /api/v1/merchant/reservations/:id/pickup` dengan `{pickupCode,offlinePaymentConfirmed:true}`. Pembayaran tetap luring saat penyerahan. Pickup sukses mengubah RESERVED→PICKED_UP sekali; replay kode benar mempertahankan timestamp/payment, termasuk setelah deadline. Kode salah 400, deadline berlalu 409, cancelled/withdrawn 409. Rate limit reservasi 60/IP/15 menit dan pickup 30/IP/15 menit per proses, disertai Retry-After.

`POST /api/v1/merchant/offers/:id/withdraw` menerima `{reason}` 5–500 karakter. WITHDRAWN terminal; alasan pertama dipertahankan. Semua reservasi RESERVED yang belum melewati deadline dibatalkan atomik dengan alasan; PICKED_UP/expired tetap, stok tidak dikembalikan. Reserve/pickup/withdraw selalu mengunci offer sebelum reservation dan memeriksa waktu server setelah lock. Withdrawal yang selesai lebih dulu mencegah reservasi/pickup berikutnya. Tidak ada push/email otomatis; pembeli melihat perubahan saat refresh riwayat.

## Akun dan mitra M2

Migrasi `20260926010000_accounts_and_ownership` menambah User/Session dan owner restoran nullable. Data lama tetap ada; restoran tanpa owner tidak muncul untuk mitra sampai operator menautkannya. Public register hanya BUYER dan menolak field tambahan seperti role. Password memakai scrypt N=32768/r=8/p=3 dengan salt random. Session random 32-byte disimpan sebagai SHA-256, berlaku tujuh hari; cookie HttpOnly/SameSite=Lax/Path=/ dan Secure pada production. Login/register mengganti cookie dan mencabut session lama yang dikirim; logout mencabut session di database. Reset operator mencabut semua session akun.

Semua mutasi `/api/v1` memerlukan header Origin persis `CORS_ORIGIN`. Konfigurasi harus origin HTTP(S) tanpa path/query; slash akhir dinormalisasi. Auth dan merchant memakai no-store. Login/register dibatasi bersama 20 percobaan/IP per 15 menit dengan Retry-After, tersimpan pada satu proses. Server tidak mempercayai X-Forwarded-For; di belakang proxy semua pengguna dapat berbagi batas IP proxy. Konfigurasi proxy/rate limiter lintas proses harus ditentukan saat production.

Endpoint merchant selalu memeriksa role MERCHANT dan kepemilikan restoran. Resource milik orang lain/tidak ada menghasilkan 404; role pembeli menghasilkan 403. Draf dapat diubah, penawaran terbit tidak dapat diedit. Publish memerlukan `safetyConfirmed:true`, validasi stok/harga/waktu/alergen, dan memakai lock transaksi pada offer. Publish ulang yang masih PUBLISHED tidak mengubah timestamp. Riwayat memakai status efektif EXPIRED/SOLD_OUT dan cursor terikat akun/filter.

Operator menggunakan JSON stdin terlindungi, tanpa password pada argv atau output:

```bash
npm run operator -- provision < /path/to/protected-input.json
npm run operator -- reset-password < /path/to/protected-input.json
```

File input harus mode 0600 di luar repo, atau gunakan secret manager untuk mengalirkan JSON langsung ke stdin. `provision` menerima `{email,name,password,restaurant:{name,address,id?}}`; password minimal 12 karakter wajib untuk akun baru. ID opsional menautkan restoran existing yang belum dimiliki (termasuk restoran DEMO); tidak memindahkan milik mitra lain atau mengubah password existing. Tanpa ID dibuat restoran baru. `reset-password` menerima `{email,password}`; operator terlebih dahulu memverifikasi pemilik melalui prosedur operasional. Tidak ada password default/akun production otomatis.

`npm run env:setup:development` membuat `.env` dari `.env.example` jika belum ada dan menambahkan `PICKUP_ENCRYPTION_KEY` random 32-byte hex hanya jika belum ada. Nilai tidak dicetak dan file mode 0600; nilai existing tidak ditimpa. Helper menolak production. Production membutuhkan Origin HTTPS, kredensial DB bukan default development, dan PICKUP_ENCRYPTION_KEY 64 karakter hex dari secret manager. Pertahankan kunci untuk membaca ulang pickup code saat M3; jangan memasukkan `.env`/secret ke Git atau snapshot.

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
