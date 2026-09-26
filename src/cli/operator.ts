import "dotenv/config";
import { z } from "zod";
import { createPrismaClient } from "../lib/prisma.js";
import { hashPassword } from "../lib/password.js";
import { emailSchema, passwordSchema } from "../modules/auth/auth.routes.js";

const provisionSchema = z.object({ email: emailSchema, name: z.string().trim().min(2).max(100), password: passwordSchema.optional(),
  restaurant: z.object({ id: z.uuid().optional(), name: z.string().trim().min(1).max(191), address: z.string().trim().min(1).max(255) }).strict() }).strict();
const resetSchema = z.object({ email: emailSchema, password: passwordSchema }).strict();
async function readInput() {
  if (process.stdin.isTTY) throw new Error("Kirim JSON melalui stdin terlindungi; password tidak boleh menjadi argumen CLI.");
  let input = "";
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 16384) throw new Error("Input operator terlalu besar.");
  }
  try { return JSON.parse(input) as unknown; } catch { throw new Error("Input JSON operator tidak valid."); }
}
async function main() {
  const command = process.argv[2];
  if (!["provision", "reset-password"].includes(command ?? "") || process.argv.length !== 3) {
    throw new Error("Gunakan npm run operator -- provision atau reset-password; input JSON melalui stdin.");
  }
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL belum disetel.");
  const input = await readInput();
  const db = createPrismaClient(process.env.DATABASE_URL);
  try {
    if (command === "provision") {
      const data = provisionSchema.parse(input);
      const passwordHash = data.password ? await hashPassword(data.password) : undefined;
      const result = await db.$transaction(async (tx) => {
        let user = await tx.user.findUnique({ where: { email: data.email } });
        if (user && user.role !== "MERCHANT") throw new Error("Email sudah dimiliki pembeli; role tidak diubah otomatis.");
        if (!user) {
          if (!passwordHash) throw new Error("Password minimal 12 karakter wajib untuk mitra baru.");
          user = await tx.user.create({ data: { name: data.name, email: data.email, role: "MERCHANT", passwordHash } });
        }
        let restaurant;
        if (data.restaurant.id) {
          const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM Restaurant WHERE id = ${data.restaurant.id} FOR UPDATE`;
          if (!rows.length) throw new Error("Restoran dengan ID tersebut tidak ditemukan.");
          const current = await tx.restaurant.findUniqueOrThrow({ where: { id: data.restaurant.id } });
          if (current.ownerUserId && current.ownerUserId !== user.id) throw new Error("Restoran sudah dimiliki mitra lain; tidak dipindahkan.");
          restaurant = await tx.restaurant.update({ where: { id: current.id }, data: { ownerUserId: user.id, name: data.restaurant.name, address: data.restaurant.address } });
        } else {
          restaurant = await tx.restaurant.create({ data: { ownerUserId: user.id, name: data.restaurant.name, address: data.restaurant.address } });
        }
        return { userId: user.id, restaurantId: restaurant.id };
      });
      console.log(JSON.stringify({ message: "Mitra/restoran disiapkan. Akun existing tidak diubah passwordnya.", ...result }));
    } else {
      const data = resetSchema.parse(input);
      const passwordHash = await hashPassword(data.password);
      await db.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { email: data.email }, select: { id: true } });
        if (!user) throw new Error("Akun tidak ditemukan.");
        await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
        await tx.session.deleteMany({ where: { userId: user.id } });
      });
      console.log("Password diperbarui dan semua session akun dicabut.");
    }
  } finally { await db.$disconnect(); }
}
main().catch((error: unknown) => {
  // Never print raw Prisma errors or validation inputs containing credentials.
  console.error(error instanceof z.ZodError ? "Input operator tidak valid." : error instanceof Error && !error.name.startsWith("Prisma") ? error.message : "Operasi database gagal.");
  process.exitCode = 1;
});
