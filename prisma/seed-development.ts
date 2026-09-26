import "dotenv/config";
import { createPrismaClient } from "../src/lib/prisma.js";

// Explicit opt-in; this script never runs automatically during migration/start.
if (process.env.NODE_ENV !== "development" || process.env.ALLOW_DEMO_SEED !== "true") {
  throw new Error("Seed demo membutuhkan NODE_ENV=development dan ALLOW_DEMO_SEED=true.");
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL belum disetel.");
const target = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "[::1]", "mysql"].includes(target.hostname) ||
    !/^(soresaji|sore_saji|sore_saji_dev|sore_saji_test)$/.test(target.pathname.slice(1))) {
  throw new Error("Seed demo hanya diizinkan pada database development lokal soresaji/sore_saji/sore_saji_dev/sore_saji_test.");
}
const db = createPrismaClient(databaseUrl);
const restaurantId = "22222222-2222-4222-8222-222222222222";
const now = new Date();
const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
const rows = [
  { suffix: "1", title: "DEMO — Paket nasi telur", quantity: 5, start: -1, end: 6 },
  { suffix: "2", title: "DEMO — Roti sore", quantity: 8, start: -1, end: 6 },
  { suffix: "3", title: "DEMO — Paket sayur", quantity: 4, start: -1, end: 8 },
  { suffix: "4", title: "DEMO — Belum waktu pengambilan", quantity: 5, start: 24, end: 30 },
  { suffix: "5", title: "DEMO — Waktu pengambilan berakhir", quantity: 5, start: -6, end: -1 },
  { suffix: "6", title: "DEMO — Stok habis", quantity: 0, start: -1, end: 6 },
];
try {
  await db.$transaction(async (tx) => {
    await tx.restaurant.upsert({ where: { id: restaurantId },
      create: { id: restaurantId, name: "Warung DEMO SoreSaji", address: "Alamat contoh Batam — bukan mitra nyata" },
      update: { name: "Warung DEMO SoreSaji", address: "Alamat contoh Batam — bukan mitra nyata" } });
    for (const row of rows) {
      const id = `11111111-1111-4111-8111-11111111111${row.suffix}`;
      const data = { restaurantId, title: row.title, description: "Data demo development. Bukan makanan/mitra nyata.",
        allergenInfo: "Mengandung atau dapat terpapar telur, susu dan gluten. Informasi lain belum diketahui.",
        imageUrl: null, originalPriceRupiah: 30000, salePriceRupiah: 18000,
        quantity: row.quantity, pickupStartAt: at(row.start), pickupEndAt: at(row.end),
        safetyConfirmedAt: now, status: "PUBLISHED" as const };
      await tx.offer.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
  });
  console.log("Seed development: 1 restoran DEMO, 3 aktif, 1 future, 1 expired, 1 sold-out. Tidak menghapus data lain.");
} finally {
  await db.$disconnect();
}
