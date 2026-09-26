import "dotenv/config";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";
import { createPrismaClient } from "./lib/prisma.js";
import { PrismaOfferRepository } from "./modules/offers/offer.repository.js";
import { OfferService } from "./modules/offers/offer.service.js";

const env = loadEnv();
const db = createPrismaClient(env.DATABASE_URL);
const offerService = new OfferService(new PrismaOfferRepository(db));
const server = createServer(createApp({ offerService, corsOrigin: env.CORS_ORIGIN }));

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
