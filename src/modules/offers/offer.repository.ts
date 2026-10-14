import type { Database } from "../../lib/prisma.js";

export type AvailableOffer = {
  id: string; title: string; description: string | null;
  allergenInfo: string | null; imageUrl: string | null; photoMimeType?: string | null;
  originalPriceRupiah: number; salePriceRupiah: number; quantity: number;
  pickupStartAt: Date; pickupEndAt: Date;
  restaurant: { id: string; name: string; address: string };
};
export type OfferCursor = { pickupEndAt: Date; id: string };
export interface OfferRepository {
  findAvailable(now: Date, limit: number, cursor?: OfferCursor): Promise<AvailableOffer[]>;
  findAvailableById(id: string, now: Date): Promise<AvailableOffer | null>;
  findPhoto(id: string): Promise<{ photoData: Uint8Array | null; photoMimeType: string | null } | null>;
}
const publicSelect = {
  id: true, title: true, description: true, allergenInfo: true, imageUrl: true, photoMimeType: true,
  originalPriceRupiah: true, salePriceRupiah: true, quantity: true,
  pickupStartAt: true, pickupEndAt: true,
  restaurant: { select: { id: true, name: true, address: true } },
} as const;
function activeWhere(now: Date) {
  return { status: "PUBLISHED" as const, quantity: { gt: 0 }, safetyConfirmedAt: { not: null },
    pickupStartAt: { lte: now }, pickupEndAt: { gt: now } };
}
export class PrismaOfferRepository implements OfferRepository {
  constructor(private readonly db: Database) {}
  findAvailable(now: Date, limit: number, cursor?: OfferCursor): Promise<AvailableOffer[]> {
    return this.db.offer.findMany({
      where: { ...activeWhere(now), ...(cursor ? { OR: [
        { pickupEndAt: { gt: cursor.pickupEndAt } },
        { pickupEndAt: cursor.pickupEndAt, id: { gt: cursor.id } },
      ] } : {}) },
      select: publicSelect, orderBy: [{ pickupEndAt: "asc" }, { id: "asc" }], take: limit,
    });
  }
  findAvailableById(id: string, now: Date): Promise<AvailableOffer | null> {
    return this.db.offer.findFirst({ where: { id, ...activeWhere(now) }, select: publicSelect });
  }
  findPhoto(id: string) {
    return this.db.offer.findFirst({ where: { id, status: { in: ["PUBLISHED", "SOLD_OUT", "EXPIRED"] }, safetyConfirmedAt: { not: null } },
      select: { photoData: true, photoMimeType: true } });
  }
}
