import cors from "cors";
import express from "express";
import helmet from "helmet";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { createOfferRouter } from "./modules/offers/offer.routes.js";
import type { OfferService } from "./modules/offers/offer.service.js";
import type { AuthService } from "./modules/auth/auth.service.js";
import type { MerchantService } from "./modules/merchant/merchant.service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createMerchantRouter } from "./modules/merchant/merchant.routes.js";
import { requireMutationOrigin } from "./middleware/origin.js";
import type { ReservationService } from "./modules/reservations/reservation.service.js";
import { createMerchantReservationRouter, createReservationRouter } from "./modules/reservations/reservation.routes.js";
import type { Readiness } from "./lib/readiness.js";

export function createApp(deps: { offerService: OfferService; authService: AuthService; merchantService: MerchantService; reservationService: ReservationService; readiness: Readiness; trustProxy: string[]; corsOrigin: string; production: boolean }) {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", deps.trustProxy.length ? deps.trustProxy : false);
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigin, credentials: true, exposedHeaders: ["Retry-After"] }));
  app.use("/api/v1", requireMutationOrigin(deps.corsOrigin));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/ready", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    if (await deps.readiness.check()) res.json({ status: "ready" });
    else res.status(503).json({ error: { code: "SERVICE_UNAVAILABLE", message: "Layanan belum siap." } });
  });
  app.use("/api/v1/offers", createOfferRouter(deps.offerService));
  app.use("/api/v1/auth", createAuthRouter(deps.authService, deps.production));
  app.use("/api/v1/merchant", createMerchantRouter(deps.merchantService, deps.authService));
  app.use("/api/v1/merchant", createMerchantReservationRouter(deps.reservationService, deps.authService));
  app.use("/api/v1/reservations", createReservationRouter(deps.reservationService, deps.authService));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
