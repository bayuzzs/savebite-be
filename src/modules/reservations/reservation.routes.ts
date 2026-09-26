import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { currentUser, requireMerchant, requireSession } from "../auth/auth.middleware.js";
import type { AuthService } from "../auth/auth.service.js";
import { createReservationSchema, merchantReservationListSchema, pickupSchema, reservationListSchema } from "./reservation.validation.js";
import type { ReservationService } from "./reservation.service.js";

const requireBuyer: RequestHandler = (_req, res, next) => {
  if (currentUser(res).role !== "BUYER") throw new ApiError(403, "FORBIDDEN", "Reservasi hanya untuk pembeli.");
  next();
};
export function createReservationRouter(service: ReservationService, auth: AuthService) {
  const router = Router();
  router.use(requireSession(auth), requireBuyer);
  router.get("/", async (req, res) => res.json(await service.list(currentUser(res).id, false, reservationListSchema.parse(req.query))));
  router.post("/", rateLimit(60, 15 * 60 * 1000), async (req, res) => {
    const key = z.uuid().parse(req.headers["idempotency-key"]);
    const result = await service.reserve(currentUser(res).id, key, createReservationSchema.parse(req.body));
    res.status(result.created ? 201 : 200).json({ data: result.data });
  });
  router.get("/:reservationId", async (req, res) => res.json({ data: await service.getBuyer(currentUser(res).id, z.uuid().parse(req.params.reservationId)) }));
  return router;
}
export function createMerchantReservationRouter(service: ReservationService, auth: AuthService) {
  const router = Router();
  router.use(requireSession(auth), requireMerchant);
  router.get("/reservations", async (req, res) => res.json(await service.list(currentUser(res).id, true, merchantReservationListSchema.parse(req.query))));
  router.post("/reservations/:reservationId/pickup", rateLimit(30, 15 * 60 * 1000), async (req, res) => {
    const input = pickupSchema.parse(req.body);
    res.json({ data: await service.pickup(currentUser(res).id, z.uuid().parse(req.params.reservationId), input.pickupCode) });
  });
  return router;
}
