import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { lstat, readFile, writeFile, rename, chmod } from "node:fs/promises";
import { createPrismaClient } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";
import { PickupCodeCrypto } from "../src/lib/pickup-code.js";
import { accounts, restaurants, menus, offerId, photo } from "./seed-fixtures.js";

const marker = "<!-- soresaji-realistic-seed-accounts:v1 -->";
const accountFile = new URL("../../docs/accounts-local.md", import.meta.url);
async function main() {
  if (process.env.NODE_ENV !== "development" || process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("Seed hanya untuk development dengan ALLOW_DEMO_SEED=true.");
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL belum disetel.");
  const target = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1", "[::1]", "mysql"].includes(target.hostname) ||
      !/^(soresaji|sore_saji|sore_saji_dev|sore_saji_test)$/.test(target.pathname.slice(1))) {
    throw new Error("Seed hanya untuk DB lokal development SaveBite.");
  }
  // Never overwrite an unrelated document or follow a symlink containing credentials.
  const previousPasswords = new Map<string, string>();
  try {
    const stat = await lstat(accountFile);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Dokumen akun harus file biasa.");
    const previous = await readFile(accountFile, "utf8");
    if (!previous.startsWith(marker)) throw new Error("Dokumen akun existing bukan hasil seed ini.");
    for (const line of previous.split("\n")) {
      const match = line.match(/\| ([^| ]+@soresaji\.test) \| ([A-Za-z0-9!_-]+) \|/);
      if (match) previousPasswords.set(match[1]!, match[2]!);
    }
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
  const credentials = accounts.map((account) => ({
    ...account, password: previousPasswords.get(account.email) ?? `SoreSaji!${randomBytes(12).toString("base64url")}`,
  }));
  const db = createPrismaClient(databaseUrl);
  const crypto = new PickupCodeCrypto(process.env.PICKUP_ENCRYPTION_KEY ?? "");
  const now = new Date();
  const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
  try {
    // Validate all ownership collisions before changing any fixture account.
    for (const account of accounts) {
      const existing = await db.user.findFirst({ where: { OR: [{ id: account.id }, { email: account.email }] } });
      if (existing && (existing.id !== account.id || existing.email !== account.email || existing.role !== account.role)) {
        throw new Error("Fixture akun bertabrakan dengan data existing; tidak ditimpa.");
      }
    }
    for (const restaurant of restaurants) {
      const existing = await db.restaurant.findUnique({ where: { id: restaurant.id } });
      if (existing && existing.ownerUserId !== restaurant.ownerUserId) {
        throw new Error("Fixture restoran bertabrakan dengan owner existing; tidak dipindahkan.");
      }
    }
    // Account transactions do not retain User locks while later Offer locks are acquired.
    for (const account of credentials) {
      const passwordHash = await hashPassword(account.password);
      await db.$transaction(async (tx) => {
        const { password: _password, ...data } = account;
        await tx.user.upsert({ where: { id: account.id }, create: { ...data, passwordHash }, update: { name: account.name, passwordHash } });
        await tx.session.deleteMany({ where: { userId: account.id } });
      });
    }
    const table = credentials.map((account, i) =>
      `| ${account.role} | ${account.name} | ${account.email} | ${account.password} | ${i < 4 ? restaurants[i]!.name : "Pembeli"} |`).join("\n");
    const document = `${marker}
# Akun lokal SaveBite

Hanya untuk pengujian localhost, bukan akun production. Semua nama/restoran/alamat adalah fiktif. File ini memuat password lokal: jangan commit, masukkan ZIP source atau bagikan secara publik.

| Role | Nama | Email | Password lokal | Restoran / akses |
| --- | --- | --- | --- | --- |
${table}

## Cara memakai
- Buka http://localhost:3000/login. BUYER bisa reservasi dan melihat riwayat/kode sendiri.
- MERCHANT membuka /merchant dan /merchant/reservations, hanya restoran miliknya.
- Nabila memiliki contoh aktif, sudah diambil dan expired. Reza memiliki contoh aktif dan dibatalkan.
- Tidak ada role ADMIN atau akun operator di aplikasi. Operator memakai CLI lokal, bukan login web.
- Seed ulang mempertahankan password pada file ini dan mencabut session fixture. Setelah seed, masuk kembali.
- Penawaran yang sudah punya reservation tidak direset stok/jadwalnya; reseed bukan penghapusan transaksi.
- Gambar sama dipakai sebagai ilustrasi, bukan foto setiap menu/restoran. Foto oleh ${photo.author}: [Unsplash](${photo.source}), [lisensi](https://unsplash.com/license).
- Akun dan gambar ini tidak menunjukkan kemitraan dengan restoran nyata.

## Seed ulang
Dari savebite-be: NODE_ENV=development ALLOW_DEMO_SEED=true npm run db:seed:development.
File diperbarui oleh seed, permission0600, berada di wrapper docs di luar Git kedua repo.
`;
    const temporary = new URL(`../../docs/.accounts-${randomUUID()}.tmp`, import.meta.url);
    await writeFile(temporary, document, { flag: "wx", mode: 0o600 });
    await rename(temporary, accountFile);
    await chmod(accountFile, 0o600);
    for (const restaurant of restaurants) {
      await db.restaurant.upsert({ where: { id: restaurant.id }, create: restaurant, update: { name: restaurant.name, address: restaurant.address } });
    }
    for (const [r, group] of menus.entries()) {
      for (const [m, [title, description, originalPriceRupiah, salePriceRupiah, quantity, allergenInfo]] of group.entries()) {
        const id = offerId(r, m);
        const special = m === 4;
        const status = special && r === 0 ? "DRAFT" : special && r === 2 ? "WITHDRAWN" : "PUBLISHED";
        const start = special && r === 1 ? 24 : special && r === 3 ? -26 : -1;
        const end = special && r === 1 ? 30 : special && r === 3 ? -20 : 4 + r;
        const data = { restaurantId: restaurants[r]!.id, title, description: `${description} Foto ilustrasi.`,
          allergenInfo, imageUrl: photo.url, originalPriceRupiah, salePriceRupiah, quantity,
          pickupStartAt: at(start), pickupEndAt: at(end), status, safetyConfirmedAt: status === "DRAFT" ? null : now,
          withdrawalReason: status === "WITHDRAWN" ? "Persediaan lauk tidak dapat diserahkan." : null } as const;
        await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${id} FOR UPDATE`;
          const linked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM Reservation WHERE offerId = ${id} FOR UPDATE`;
          const existing = await tx.offer.findUnique({ where: { id } });
          if (existing && existing.restaurantId !== data.restaurantId) throw new Error("Fixture offer collision.");
          // Preserve allocations, terminal state and original deadline after product testing.
          if (linked.length) return;
          await tx.offer.upsert({ where: { id }, create: { id, ...data }, update: data });
        });
      }
    }
    const history = [
      { buyer: 4, restaurant: 0, menu: 0, status: "RESERVED" as const, quantity: 1 },
      { buyer: 4, restaurant: 1, menu: 0, status: "PICKED_UP" as const, quantity: 2 },
      { buyer: 4, restaurant: 3, menu: 4, status: "EXPIRED" as const, quantity: 1 },
      { buyer: 5, restaurant: 3, menu: 0, status: "RESERVED" as const, quantity: 2 },
      { buyer: 5, restaurant: 2, menu: 4, status: "CANCELLED" as const, quantity: 1 },
    ];
    for (const [index, fixture] of history.entries()) {
      const id = `88888888-8888-4888-8888-${String(index + 1).padStart(12, "0")}`;
      const targetOffer = offerId(fixture.restaurant, fixture.menu);
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${targetOffer} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM Reservation WHERE id = ${id} FOR UPDATE`;
        const existing = await tx.reservation.findUnique({ where: { id } });
        if (existing) return;
        const offer = await tx.offer.findUniqueOrThrow({ where: { id: targetOffer }, include: { restaurant: true } });
        const changed = await tx.offer.updateMany({ where: { id: offer.id, quantity: { gte: fixture.quantity } }, data: { quantity: { decrement: fixture.quantity } } });
        if (changed.count !== 1) throw new Error("Stok fixture tidak cukup.");
        await tx.reservation.create({ data: { id, buyerUserId: accounts[fixture.buyer]!.id,
          offerId: offer.id, restaurantId: offer.restaurantId,
          idempotencyKey: `99999999-9999-4999-8999-${String(index + 1).padStart(12, "0")}`,
          offerTitle: offer.title, restaurantName: offer.restaurant.name, restaurantAddress: offer.restaurant.address,
          quantity: fixture.quantity, unitPriceRupiah: offer.salePriceRupiah,
          totalPriceRupiah: offer.salePriceRupiah * fixture.quantity, pickupDeadlineAt: offer.pickupEndAt,
          reservedAt: fixture.status === "EXPIRED" ? at(-25) : at(-0.5), status: fixture.status,
          pickedUpAt: fixture.status === "PICKED_UP" ? at(-0.1) : null,
          offlinePaymentConfirmed: fixture.status === "PICKED_UP",
          cancellationReason: fixture.status === "CANCELLED" ? "Persediaan lauk tidak dapat diserahkan." : null,
          ...crypto.create(id) } });
      });
    }
    // Archive only the exact technical fixtures made by this task; never delete orders.
    const obsolete = await db.offer.findMany({ where: { OR: [
      { title: { startsWith: "DEMO —" }, restaurant: { id: "22222222-2222-4222-8222-222222222222", ownerUserId: null } },
      { title: { in: ["DEV transaksi M3", "DEV isolated key race probe"] },
        restaurant: { name: "Warung DEV M3", address: "Data development, bukan mitra nyata" } },
    ], status: { not: "WITHDRAWN" } }, select: { id: true } });
    for (const { id } of obsolete) {
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${id} FOR UPDATE`;
        await tx.reservation.updateMany({ where: { offerId: id, status: "RESERVED", pickupDeadlineAt: { gt: now } },
          data: { status: "CANCELLED", cancellationReason: "Data pengujian teknis diarsipkan saat refresh katalog lokal." } });
        await tx.offer.update({ where: { id }, data: { status: "WITHDRAWN", withdrawalReason: "Fixture teknis lama diarsipkan, tidak dihapus." } });
      });
    }
    console.log("Seed realistis: 4 restoran fiktif, 20 penawaran, 6 akun (2 BUYER/4 MERCHANT), 5 reservasi contoh. Data lain tidak dihapus.");
    console.log("Akun/password lokal tersimpan di ../docs/accounts-local.md (0600), tidak dicetak dan di luar Git/ZIP.");
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Seed gagal. Periksa target lokal, ownership fixture dan konfigurasi; detail/kredensial tidak dicetak."); process.exitCode = 1; });
