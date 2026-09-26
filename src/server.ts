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

const env = loadEnv();
const db = createPrismaClient(env.DATABASE_URL);
const offerService = new OfferService(new PrismaOfferRepository(db));
const authService = new AuthService(new AuthRepository(db));
const merchantService = new MerchantService(new MerchantRepository(db));
const reservationService = new ReservationService(new ReservationRepository(db), new PickupCodeCrypto(env.PICKUP_ENCRYPTION_KEY ?? ""));
const server = createServer(createApp({ offerService, authService, merchantService, reservationService, corsOrigin: env.CORS_ORIGIN, production: env.NODE_ENV === "production" }));

server.listen(env.PORT, () => console.info(`SoreSaji API berjalan di http://localhost:${env.PORT}`));

function shutdown(signal: string) {
  console.info(`Menerima ${signal}; menutup server...`);
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
