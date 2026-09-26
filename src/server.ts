import "dotenv/config";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createPrismaClient } from "./lib/prisma.js";
import { PrismaOfferRepository } from "./modules/offers/offer.repository.js";
import { OfferService } from "./modules/offers/offer.service.js";
import { AuthRepository } from "./modules/auth/auth.repository.js";
import { AuthService } from "./modules/auth/auth.service.js";
import { MerchantRepository } from "./modules/merchant/merchant.repository.js";
import { MerchantService } from "./modules/merchant/merchant.service.js";
import { ReservationRepository } from "./modules/reservations/reservation.repository.js";
import { ReservationService } from "./modules/reservations/reservation.service.js";
import { PickupCodeCrypto } from "./lib/pickup-code.js";
import { Readiness } from "./lib/readiness.js";
import { ZodError } from "zod";

let env: ReturnType<typeof loadEnv>;
try { env = loadEnv(); }
catch (error) {
  const fields = error instanceof ZodError ? [...new Set(error.issues.map((issue) => issue.path.join(".")))].join(", ") : "konfigurasi";
  console.error(`Startup ditolak: periksa ${fields}. Nilai konfigurasi tidak ditampilkan.`);
  process.exit(1);
}
let db: ReturnType<typeof createPrismaClient>;
try { db = createPrismaClient(env.DATABASE_URL, env); }
catch { console.error("Startup ditolak: periksa konfigurasi koneksi/sertifikat/public key database. Nilai tidak ditampilkan."); process.exit(1); }
const offerService = new OfferService(new PrismaOfferRepository(db));
const authService = new AuthService(new AuthRepository(db));
const merchantService = new MerchantService(new MerchantRepository(db));
const reservationService = new ReservationService(new ReservationRepository(db), new PickupCodeCrypto(env.PICKUP_ENCRYPTION_KEY));
const readiness = new Readiness(() => db.$queryRaw`SELECT 1`);
const server = createServer(createApp({ offerService, authService, merchantService, reservationService, readiness, trustProxy: env.TRUST_PROXY, corsOrigin: env.CORS_ORIGIN, production: env.NODE_ENV === "production" }));

server.listen(env.PORT, () => console.info(`SoreSaji API berjalan pada port ${env.PORT}.`));
server.on("error", () => { console.error("Server gagal menerima koneksi. Periksa port/service tanpa membagikan secret."); shutdown("server error"); });

let shuttingDown = false;
function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  readiness.stop();
  console.info(`Menerima ${signal}; menutup server...`);
  const deadline = setTimeout(() => {
    console.error("Batas shutdown 10 detik tercapai.");
    server.closeAllConnections();
    process.exit(1);
  }, 10000);
  deadline.unref();
  server.close(async () => {
    try { await db.$disconnect(); clearTimeout(deadline); process.exit(signal === "server error" ? 1 : 0); }
    catch { console.error("Penutupan database gagal."); process.exit(1); }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
