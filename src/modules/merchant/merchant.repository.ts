import type { Prisma } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/prisma.js";
import { ApiError } from "../../lib/api-error.js";

const merchantSelect = {
  id: true, title: true, description: true, allergenInfo: true, imageUrl: true, photoMimeType: true,
  originalPriceRupiah: true, salePriceRupiah: true, quantity: true,
  pickupStartAt: true, pickupEndAt: true, status: true, safetyConfirmedAt: true,
  withdrawalReason: true, createdAt: true, updatedAt: true,
  restaurant: { select: { id: true, name: true, address: true } },
} as const;
export type MerchantOffer = Prisma.OfferGetPayload<{ select: typeof merchantSelect }>;
export type MerchantFilter = { restaurantId?: string; status?: string };
export type MerchantCursor = { createdAt: Date; id: string };
export function effectiveStatus(offer: { status: string; pickupEndAt: Date; quantity: number }, now: Date) {
  if (offer.status === "DRAFT" || offer.status === "WITHDRAWN") return offer.status;
  if (offer.status === "EXPIRED" || offer.pickupEndAt <= now) return "EXPIRED";
  if (offer.status === "SOLD_OUT" || offer.quantity === 0) return "SOLD_OUT";
  return "PUBLISHED";
}
function statusWhere(status: string | undefined, now: Date): Prisma.OfferWhereInput {
  if (status === "EXPIRED") return { OR: [{ status: "EXPIRED" }, { status: { in: ["PUBLISHED", "SOLD_OUT"] }, pickupEndAt: { lte: now } }] };
  if (status === "SOLD_OUT") return { pickupEndAt: { gt: now }, OR: [{ status: "SOLD_OUT" }, { status: "PUBLISHED", quantity: 0 }] };
  if (status === "PUBLISHED") return { status: "PUBLISHED", quantity: { gt: 0 }, pickupEndAt: { gt: now } };
  return status === "DRAFT" || status === "WITHDRAWN" ? { status } : {};
}
export class MerchantRepository {
  constructor(private readonly db: Database) {}
  listRestaurants(userId: string) {
    return this.db.restaurant.findMany({ where: { ownerUserId: userId }, select: { id: true, name: true, address: true }, orderBy: { name: "asc" } });
  }
  async requireRestaurant(userId: string, id: string) {
    const row = await this.db.restaurant.findFirst({ where: { id, ownerUserId: userId }, select: { id: true } });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Restoran tidak ditemukan.");
  }
  listOffers(userId: string, filter: MerchantFilter, now: Date, limit: number, cursor?: MerchantCursor) {
    return this.db.offer.findMany({
      where: { restaurant: { ownerUserId: userId }, ...(filter.restaurantId ? { restaurantId: filter.restaurantId } : {}),
        AND: [statusWhere(filter.status, now), ...(cursor ? [{ OR: [
          { createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } },
        ] }] : [])] },
      select: merchantSelect, take: limit, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }
  async getOffer(userId: string, id: string) {
    const row = await this.db.offer.findFirst({ where: { id, restaurant: { ownerUserId: userId } }, select: merchantSelect });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Penawaran tidak ditemukan.");
    return row;
  }
  getPhoto(userId: string, id: string) {
    return this.db.offer.findFirst({ where: { id, restaurant: { ownerUserId: userId } }, select: { photoData: true, photoMimeType: true } });
  }
  createOffer(data: Prisma.OfferUncheckedCreateInput) { return this.db.offer.create({ data, select: merchantSelect }); }
  mutateOffer(userId: string, id: string, getPatch: (row: MerchantOffer) => Prisma.OfferUpdateInput | null) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${id} FOR UPDATE`;
      const row = await tx.offer.findFirst({ where: { id, restaurant: { ownerUserId: userId } }, select: merchantSelect });
      if (!row) throw new ApiError(404, "NOT_FOUND", "Penawaran tidak ditemukan.");
      const patch = getPatch(row);
      return patch ? tx.offer.update({ where: { id }, data: patch, select: merchantSelect }) : row;
    });
  }
  withdrawOffer(userId: string, id: string, reason: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${id} FOR UPDATE`;
      const now = new Date();
      const offer = await tx.offer.findFirst({ where: { id, restaurant: { ownerUserId: userId } }, select: merchantSelect });
      if (!offer) throw new ApiError(404, "NOT_FOUND", "Penawaran tidak ditemukan.");
      if (offer.status === "WITHDRAWN") return offer;
      // Offer lock is acquired first; the UPDATE locks affected reservation rows second.
      await tx.reservation.updateMany({ where: { offerId: id, status: "RESERVED", pickupDeadlineAt: { gt: now } },
        data: { status: "CANCELLED", cancellationReason: reason } });
      return tx.offer.update({ where: { id }, data: { status: "WITHDRAWN", withdrawalReason: reason }, select: merchantSelect });
    });
  }
}
