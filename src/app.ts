import cors from "cors";
import express from "express";
import helmet from "helmet";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { createOfferRouter } from "./modules/offers/offer.routes.js";
import type { OfferService } from "./modules/offers/offer.service.js";

export function createApp(deps: { offerService: OfferService; corsOrigin: string }) {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/v1/offers", createOfferRouter(deps.offerService));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
