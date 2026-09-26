import { Router } from "express";
import { z } from "zod";
import type { OfferService } from "./offer.service.js";

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function createOfferRouter(service: OfferService) {
  const router = Router();

  router.get("/", async (req, res) => {
    const { limit } = listQuery.parse(req.query);
    const data = await service.listAvailable(limit);
    res.json({ data });
  });

  return router;
}
