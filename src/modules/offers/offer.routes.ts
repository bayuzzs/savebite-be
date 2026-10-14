import { Router } from "express";
import { z } from "zod";
import { sendOfferPhoto } from "../../lib/offer-photo.js";
import type { OfferService } from "./offer.service.js";

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(1024).optional(),
});

export function createOfferRouter(service: OfferService) {
  const router = Router();

  router.get("/", async (req, res) => {
    const { limit, cursor } = listQuery.parse(req.query);
    res.set("Cache-Control", "no-store").json(await service.listAvailable(limit, cursor));
  });

  router.get("/:offerId/photo", async (req, res) => {
    sendOfferPhoto(res, await service.getPhoto(z.uuid().parse(req.params.offerId)), true);
  });

  router.get("/:offerId", async (req, res) => {
    const id = z.uuid().parse(req.params.offerId);
    res.set("Cache-Control", "no-store").json({ data: await service.getAvailable(id) });
  });

  return router;
}
