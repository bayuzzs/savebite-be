import type { Database } from "../../lib/prisma.js";

export type AvailableOffer = {
  id: string;
  title: string;
  description: string | null;
  originalPriceRupiah: number;
  salePriceRupiah: number;
  quantity: number;
  pickupStartAt: Date;
  pickupEndAt: Date;
  restaurant: { id: string; name: string; address: string };
};

export interface OfferRepository {
  findAvailable(now: Date, limit: number): Promise<AvailableOffer[]>;
}

export class PrismaOfferRepository implements OfferRepository {
  constructor(private readonly db: Database) {}

  findAvailable(now: Date, limit: number): Promise<AvailableOffer[]> {
    return this.db.offer.findMany({
      where: {
        status: "PUBLISHED",
        quantity: { gt: 0 },
        safetyConfirmedAt: { not: null },
        pickupStartAt: { lte: now },
        pickupEndAt: { gt: now },
      },
      select: {
        id: true,
        title: true,
        description: true,
        originalPriceRupiah: true,
        salePriceRupiah: true,
        quantity: true,
        pickupStartAt: true,
        pickupEndAt: true,
        restaurant: { select: { id: true, name: true, address: true } },
      },
      orderBy: { pickupEndAt: "asc" },
      take: limit,
    });
  }
}
