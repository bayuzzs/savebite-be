import type { OfferRepository } from "./offer.repository.js";

export class OfferService {
  constructor(private readonly repository: OfferRepository) {}

  async listAvailable(limit: number, now = new Date()) {
    const offers = await this.repository.findAvailable(now, limit);
    return offers.map((offer) => ({
      id: offer.id,
      title: offer.title,
      description: offer.description,
      originalPriceRupiah: offer.originalPriceRupiah,
      salePriceRupiah: offer.salePriceRupiah,
      quantity: offer.quantity,
      pickupStartAt: offer.pickupStartAt.toISOString(),
      pickupEndAt: offer.pickupEndAt.toISOString(),
      restaurant: offer.restaurant,
    }));
  }
}
