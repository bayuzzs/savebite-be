import { Router } from "express";
import { z } from "zod";
import { currentUser, requireMerchant, requireSession } from "../auth/auth.middleware.js";
import type { AuthService } from "../auth/auth.service.js";
import { createOfferSchema, offerStatuses, patchOfferSchema } from "./merchant.validation.js";
import type { MerchantService } from "./merchant.service.js";

const listSchema = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20), cursor: z.string().min(1).max(1024).optional(),
  restaurantId: z.uuid().optional(), status: z.enum(offerStatuses).optional() });
export function createMerchantRouter(service: MerchantService, auth: AuthService) {
  const router = Router();
  router.use(requireSession(auth), requireMerchant);
  router.get("/restaurants", async (_req, res) => res.json({ data: await service.listRestaurants(currentUser(res).id) }));
  router.get("/offers", async (req, res) => res.json(await service.listOffers(currentUser(res).id, listSchema.parse(req.query))));
  router.post("/offers", async (req, res) => res.status(201).json({ data: await service.createOffer(currentUser(res).id, createOfferSchema.parse(req.body)) }));
  router.get("/offers/:offerId", async (req, res) => res.json({ data: await service.getOffer(currentUser(res).id, z.uuid().parse(req.params.offerId)) }));
  router.patch("/offers/:offerId", async (req, res) => res.json({ data: await service.patchOffer(currentUser(res).id, z.uuid().parse(req.params.offerId), patchOfferSchema.parse(req.body)) }));
  router.post("/offers/:offerId/publish", async (req, res) => {
    z.object({ safetyConfirmed: z.literal(true) }).strict().parse(req.body);
    res.json({ data: await service.publishOffer(currentUser(res).id, z.uuid().parse(req.params.offerId)) });
  });
  router.post("/offers/:offerId/withdraw", async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(5).max(500) }).strict().parse(req.body);
    res.json({ data: await service.withdrawOffer(currentUser(res).id, z.uuid().parse(req.params.offerId), reason) });
  });
  return router;
}
