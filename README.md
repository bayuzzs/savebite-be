# SaveBite backend

## Menjalankan aplikasi

API Express 5, TypeScript, Prisma 7 dan MySQL 8.4. Gunakan Node.js 24 LTS, npm, Docker dan Compose. Dari root backend:

```bash
npm ci
npm run env:setup:development
docker compose up -d --wait db
npm run db:deploy
# Opsional, hanya DEMO development:
NODE_ENV=development ALLOW_DEMO_SEED=true npm run db:seed:development
npm run dev
```

Helper membuat `.env` hanya jika belum ada dan mempertahankan semua nilai existing; kunci pickup ditambah hanya jika belum ada. `db:deploy` menjalankan migrasi lalu generate client agar checkout baru dapat menjalankan seed/dev. Default port API 4000, FE Origin http://localhost:3000, MySQL localhost:3307/soresaji. Port DB Compose terikat 127.0.0.1; kredensial contoh khusus development.

Hasil compile dan operator production:

```bash
npm run build
npm start
node dist/cli/operator.js provision < /path/to/protected-input.json
node dist/cli/operator.js reset-password < /path/to/protected-input.json
```

`GET /health` memeriksa proses. `GET /ready` memeriksa DB dengan respons maksimal sekitar dua detik dan cache satu detik. Hanya satu query berjalan; query timeout tetap in-flight sampai selesai agar polling tidak menumpuk query. Sukses 200 `{status:ready}`, gagal/timeout/shutdown 503 SERVICE_UNAVAILABLE; no-store dan tanpa detail DB. SIGTERM/SIGINT menandai tidak siap, menutup HTTP lalu DB dengan deadline total sepuluh detik.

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

Mitra dapat mengunggah foto pada `POST /api/v1/merchant/offers` dan mengganti/menghapusnya pada `PATCH /api/v1/merchant/offers/:offerId` selama masih DRAFT. Kirim `multipart/form-data`: semua field penawaran tetap part teks, file di part `photo` (JPEG/PNG/WebP, maksimal 2 MB), atau `removePhoto=true` untuk menghapus. `application/json` dan `imageUrl` HTTPS lama tetap didukung untuk kompatibilitas/seed. Foto disimpan pada kolom `Offer.photoData`/`photoMimeType` melalui migrasi `20260929000000_offer_uploaded_photo`; respons JSON hanya mengandung `photoUrl`, bukan byte. Foto draf tersedia di endpoint mitra yang memeriksa kepemilikan, sementara foto penawaran terbit tersedia di endpoint publik. Body multipart dibatasi 3 MB dan foto di atas 2 MB menghasilkan `413 PHOTO_TOO_LARGE`.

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

Seed realistis opsional hanya untuk development lokal. Semua restoran/nama/alamat fiktif, bukan mitra nyata. Foto ilustrasi yang sama direuse; sumber dan lisensi tercatat di `../docs/accounts-local.md`.

```bash
NODE_ENV=development ALLOW_DEMO_SEED=true npm run db:seed:development
```

Gunakan `DATABASE_URL` lokal (localhost/127.0.0.1/mysql dan database soresaji/sore_saji/sore_saji_dev/sore_saji_test). Seed menolak production/target lain dan tidak otomatis saat startup/migrasi. Fixture berisi empat restoran, 20 penawaran, dua BUYER, empat MERCHANT dan lima reservasi contoh. Password random hanya disimpan di `../docs/accounts-local.md` mode0600, tidak dicetak atau masuk repo/ZIP. Tidak ada akun ADMIN.

ID fixture tetap. Seed ulang memakai password dari dokumen hasil seed dan mencabut session fixture, tanpa mengganti role/owner data existing yang berbeda. Penawaran yang mempunyai reservasi tidak direset stok/jadwal/statusnya; reservasi existing tidak dibuat ulang. Fixture DEMO/DEV teknis lama milik task diarsipkan WITHDRAWN, bukan dihapus. Tidak untuk data operasional; login kembali setelah reseed.

Modul `offers`, `auth`, `merchant` dan `reservations` memisahkan route, service dan repository. Harga integer IDR; waktu API UTC dan frontend Asia/Jakarta. Pickup only, pembayaran luring di restoran. SafetyConfirmed adalah pernyataan mitra, bukan pemeriksaan makanan oleh aplikasi.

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

## Konfigurasi production

Koneksi DB runtime memakai `DATABASE_TLS=true` untuk TLS dengan verifikasi sertifikat/hostname; system roots dipakai jika tanpa CA tambahan. Untuk CA privat, set `DATABASE_TLS_CA_FILE` ke PEM CA yang diperoleh melalui saluran tepercaya. Tidak ada opsi mematikan verifikasi sertifikat atau meminta public key server otomatis.

MySQL caching_sha2_password memerlukan TLS atau RSA server saat autentikasi pertama (cache belum terisi). Untuk development loopback atau tunnel SSH yang sudah diverifikasi, `DATABASE_SERVER_PUBLIC_KEY_FILE` menunjuk PEM public key RSA server yang diambil melalui akses administrasi tepercaya; key dipin untuk caching_sha2/sha256. Pin melindungi pertukaran password, bukan enkripsi seluruh traffic/query; TLS direkomendasikan untuk database eksternal. Production non-loopback wajib TLS; production loopback tanpa TLS wajib pinned RSA. Jangan mempercayai public key yang didapat dari koneksi jaringan yang belum diverifikasi.

`DATABASE_TLS_CA_FILE` membutuhkan `DATABASE_TLS=true`. Query parameters pada DATABASE_URL runtime ditolak agar opsi TLS tidak terabaikan; gunakan field konfigurasi eksplisit di atas. Server, seed dan compiled operator memakai konfigurasi yang sama. Migrasi Prisma CLI adalah proses terpisah: pastikan konfigurasi TLS koneksi migration job sesuai target dan verifikasi sebelum mengakses DB eksternal; evidence lokal tidak membuktikan TLS layanan hosting.

Gunakan `NODE_ENV=production`, DATABASE_URL dengan kredensial DB tersendiri, CORS_ORIGIN HTTPS FE, PORT dan PICKUP_ENCRYPTION_KEY 64 karakter hex melalui secret manager. Kunci wajib semua mode; production menolak Origin non-HTTPS atau password DB default development. Startup error hanya mencetak nama field, tanpa nilai env. Jangan menjalankan seed/helper development di production.

```bash
# Release/migration environment dengan Prisma CLI tersedia:
npm ci
npm run build
npm run db:deploy
npm start
```

Build memerlukan dependencies development; runtime membutuhkan dist dan dependencies production. Migration job memerlukan Prisma CLI sebelum aplikasi mulai. Compiled operator `node dist/cli/operator.js` tidak memerlukan tsx.

FE/API harus HTTPS same-site pada domain induk yang sama, atau proxy same-origin. NEXT_PUBLIC_API_BASE_URL frontend menunjuk base API yang dapat diakses browser/proxy. Cookie Secure/HttpOnly/Lax tanpa Domain dan credentials include; Origin harus cocok domain FE nyata. TLS termination/routing merupakan tanggung jawab reverse proxy/hosting.

Opsional TRUST_PROXY adalah daftar literal IP/CIDR atau loopback dipisahkan koma, misalnya `127.0.0.1,::1`. True/angka hop/wildcard/CIDR /0 ditolak. Gunakan hanya jaringan proxy terkontrol, batasi akses langsung backend, dan pastikan proxy membuang/menulis ulang forwarded headers dari klien. Allowlist diterapkan sebelum limiter membaca req.ip. Default tidak mempercayai forwarded headers; di belakang proxy default dapat membatasi semua pengguna sebagai satu IP. Limiter masih satu proses, banyak replica memerlukan limiter bersama untuk batas global. CORS mengekspos Retry-After agar FE membaca cooldown.

## Aturan penting

Sebelum migrasi, backup konsisten MySQL dengan `mysqldump --single-transaction --routines --triggers`, credentials melalui protected option file/secret manager (bukan password argv). Simpan dump terenkripsi di luar repo/volume DB, dengan versi aplikasi dan daftar migrasi. Backup PICKUP_ENCRYPTION_KEY terpisah secara terenkripsi; dump DB tanpa kunci tidak cukup memulihkan pickup code.

Latih restore ke database terisolasi kosong memakai MySQL client dengan protected option file, kunci yang sesuai backup dan artefak aplikasi yang cocok. Verifikasi readiness, akun, katalog, stok, snapshot dan reservasi. Jangan menimpa DB live untuk latihan; tetapkan RPO/RTO dan simpan evidence sebelum operasi production.

Gunakan `db:deploy` untuk migrasi yang direview, bukan migrate dev/reset di production. Prisma tidak menyediakan down migration otomatis. Rollback kode hanya jika versi sebelumnya kompatibel schema baru; koreksi schema memakai migrasi forward yang direview. Restore backup memerlukan penghentian traffic/write dan keputusan kehilangan data sejak backup. Jangan menghapus tabel/volume atau memakai reset sebagai rollback. Infrastruktur/deployment aktual dan latihan backup target tetap harus diverifikasi pada lingkungan pengguna.

- Harga disimpan sebagai **rupiah bulat**, bukan pecahan floating-point.
- Aplikasi memperlakukan waktu API sebagai UTC; UI menampilkan Asia/Jakarta (WIB). Kolom MySQL `DATETIME(3)` tidak menyimpan informasi zona waktu.
- Endpoint daftar tidak menganggap makanan kedaluwarsa sebagai penawaran. Verifikasi keamanan pangan dan alur publikasi oleh mitra masih perlu dirancang serta diuji lapangan.
- Migrasi awal tersimpan di `prisma/migrations/`. Untuk perubahan schema berikutnya, jalankan `npm run db:migrate -- --name nama_perubahan` lalu commit hasil migrasi.
- Belum ada payment gateway, delivery, email/reset otomatis atau push. Onboarding/reset akses melalui operator yang memverifikasi pemilik; tidak ada password production default.
- Nilai password dalam `compose.yaml` dan `.env.example` hanya untuk pengembangan lokal. Ganti sebelum deployment.
