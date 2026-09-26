import { randomUUID } from "node:crypto";
import { Prisma, type Reservation } from "../../generated/prisma/client.js";
import type { Database } from "../../lib/prisma.js";
import { ApiError } from "../../lib/api-error.js";
import type { PickupCodeCrypto } from "../../lib/pickup-code.js";
import type { ReservationInput, ReservationList } from "./reservation.validation.js";

export type ReservationRecord = Omit<Reservation, "pickupCodeCiphertext" | "pickupCodeHash"> & {
  pickupCodeCiphertext?: string; pickupCodeHash?: string; buyer: { name: string };
};
const reservationSelect = {
  id: true, buyerUserId: true, offerId: true, restaurantId: true, idempotencyKey: true,
  offerTitle: true, restaurantName: true, restaurantAddress: true, quantity: true,
  unitPriceRupiah: true, totalPriceRupiah: true, pickupDeadlineAt: true, reservedAt: true,
  pickedUpAt: true, status: true, cancellationReason: true, offlinePaymentConfirmed: true,
  pickupCodeCiphertext: true, pickupCodeHash: true, buyer: { select: { name: true } },
} as const;
const merchantSelect = { ...reservationSelect, pickupCodeCiphertext: false, pickupCodeHash: false } as const;
export type ReservationCursor = { reservedAt: Date; id: string };
export function effectiveReservationStatus(row: { status: string; pickupDeadlineAt: Date }, now: Date) {
  return row.status === "RESERVED" && row.pickupDeadlineAt <= now ? "EXPIRED" : row.status;
}
function filterStatus(status: ReservationList["status"], now: Date): Prisma.ReservationWhereInput {
  if (status === "EXPIRED") return { OR: [{ status: "EXPIRED" }, { status: "RESERVED", pickupDeadlineAt: { lte: now } }] };
  if (status === "RESERVED") return { status, pickupDeadlineAt: { gt: now } };
  return status ? { status } : {};
}
function checkReplay(row: ReservationRecord, input: ReservationInput) {
  if (row.offerId !== input.offerId || row.quantity !== input.quantity) throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "Key reservasi sudah digunakan untuk permintaan berbeda.");
  return { row, created: false };
}
export class ReservationRepository {
  constructor(private readonly db: Database) {}
  async requireRestaurant(userId: string, restaurantId: string) {
    const row = await this.db.restaurant.findFirst({ where: { id: restaurantId, ownerUserId: userId }, select: { id: true } });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Restoran tidak ditemukan.");
  }
  list(userId: string, merchant: boolean, query: ReservationList, now: Date, cursor?: ReservationCursor) {
    return this.db.reservation.findMany({ where: {
      ...(merchant ? { restaurant: { ownerUserId: userId } } : { buyerUserId: userId }),
      ...(query.restaurantId ? { restaurantId: query.restaurantId } : {}),
      AND: [filterStatus(query.status, now), ...(cursor ? [{ OR: [
        { reservedAt: { lt: cursor.reservedAt } }, { reservedAt: cursor.reservedAt, id: { lt: cursor.id } },
      ] }] : [])],
    }, select: merchant ? merchantSelect : reservationSelect,
      orderBy: [{ reservedAt: "desc" }, { id: "desc" }], take: query.limit + 1 });
  }
  async getBuyer(userId: string, id: string) {
    const row = await this.db.reservation.findFirst({ where: { id, buyerUserId: userId }, select: reservationSelect });
    if (!row) throw new ApiError(404, "NOT_FOUND", "Reservasi tidak ditemukan.");
    return row;
  }
  private existing(buyerUserId: string, idempotencyKey: string) {
    return this.db.reservation.findUnique({ where: { buyerUserId_idempotencyKey: { buyerUserId, idempotencyKey } }, select: reservationSelect });
  }
  private replayLocked(existing: ReservationRecord, input: ReservationInput) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${existing.offerId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM Reservation WHERE id = ${existing.id} FOR UPDATE`;
      const row = await tx.reservation.findUniqueOrThrow({ where: { id: existing.id }, select: reservationSelect });
      return checkReplay(row, input);
    });
  }
  async reserve(buyerUserId: string, idempotencyKey: string, input: ReservationInput, crypto: PickupCodeCrypto) {
    const existing = await this.existing(buyerUserId, idempotencyKey);
    if (existing) return this.replayLocked(existing, input);
    try {
      return await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${input.offerId} FOR UPDATE`;
        const duplicate = await tx.reservation.findUnique({ where: { buyerUserId_idempotencyKey: { buyerUserId, idempotencyKey } }, select: reservationSelect });
        if (duplicate) {
          if (duplicate.offerId !== input.offerId) return checkReplay(duplicate, input);
          await tx.$queryRaw`SELECT id FROM Reservation WHERE id = ${duplicate.id} FOR UPDATE`;
          const row = await tx.reservation.findUniqueOrThrow({ where: { id: duplicate.id }, select: reservationSelect });
          return checkReplay(row, input);
        }
        const now = new Date();
        const offer = await tx.offer.findUnique({ where: { id: input.offerId }, include: { restaurant: true } });
        if (!offer) throw new ApiError(404, "NOT_FOUND", "Penawaran tidak ditemukan.");
        if (offer.status !== "PUBLISHED" || !offer.safetyConfirmedAt || offer.pickupStartAt > now || offer.pickupEndAt <= now || offer.quantity <= 0) {
          throw new ApiError(409, "OFFER_NOT_AVAILABLE", "Penawaran tidak tersedia untuk reservasi.");
        }
        if (offer.quantity < input.quantity) throw new ApiError(409, "STOCK_INSUFFICIENT", "Stok tidak mencukupi.");
        const changed = await tx.offer.updateMany({ where: { id: offer.id, status: "PUBLISHED", quantity: { gte: input.quantity },
          safetyConfirmedAt: { not: null }, pickupStartAt: { lte: now }, pickupEndAt: { gt: now } }, data: { quantity: { decrement: input.quantity } } });
        if (changed.count !== 1) throw new ApiError(409, "STOCK_INSUFFICIENT", "Stok tidak mencukupi.");
        const id = randomUUID();
        const row = await tx.reservation.create({ data: { id, buyerUserId, idempotencyKey, offerId: offer.id,
          restaurantId: offer.restaurantId, offerTitle: offer.title, restaurantName: offer.restaurant.name,
          restaurantAddress: offer.restaurant.address, quantity: input.quantity, unitPriceRupiah: offer.salePriceRupiah,
          totalPriceRupiah: offer.salePriceRupiah * input.quantity, pickupDeadlineAt: offer.pickupEndAt,
          reservedAt: now, ...crypto.create(id) }, select: reservationSelect });
        return { row, created: true };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // UUID/other unique failures must not be mistaken for an idempotency replay.
        const target = error.meta?.target;
        const adapterError = error.meta?.driverAdapterError as { cause?: { constraint?: { index?: string } } } | undefined;
        const index = adapterError?.cause?.constraint?.index;
        const keyConflict = Array.isArray(target) ? target.includes("buyerUserId") && target.includes("idempotencyKey") :
          (typeof target === "string" && target.includes("buyerUserId") && target.includes("idempotencyKey")) ||
          index === "Reservation_buyerUserId_idempotencyKey_key";
        if (keyConflict) {
          const winner = await this.existing(buyerUserId, idempotencyKey);
          if (winner) return this.replayLocked(winner, input);
        }
      }
      throw error;
    }
  }
  async pickup(userId: string, reservationId: string, code: string, crypto: PickupCodeCrypto) {
    const pointer = await this.db.reservation.findFirst({ where: { id: reservationId, restaurant: { ownerUserId: userId } }, select: { offerId: true } });
    if (!pointer) throw new ApiError(404, "NOT_FOUND", "Reservasi tidak ditemukan.");
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM Offer WHERE id = ${pointer.offerId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM Reservation WHERE id = ${reservationId} FOR UPDATE`;
      const now = new Date();
      const row = await tx.reservation.findFirst({ where: { id: reservationId, restaurant: { ownerUserId: userId } }, select: reservationSelect });
      if (!row) throw new ApiError(404, "NOT_FOUND", "Reservasi tidak ditemukan.");
      if (!crypto.verify(row.id, code, row.pickupCodeHash)) throw new ApiError(400, "INVALID_PICKUP_CODE", "Kode pengambilan tidak valid.");
      if (row.status === "PICKED_UP") return row;
      const offer = await tx.offer.findUniqueOrThrow({ where: { id: pointer.offerId }, select: { status: true } });
      if (row.status === "CANCELLED" || offer.status === "WITHDRAWN") throw new ApiError(409, "RESERVATION_NOT_PICKABLE", "Reservasi sudah dibatalkan atau penawaran dihentikan.");
      if (effectiveReservationStatus(row, now) === "EXPIRED") throw new ApiError(409, "RESERVATION_EXPIRED", "Batas pengambilan telah berakhir.");
      if (row.status !== "RESERVED") throw new ApiError(409, "RESERVATION_NOT_PICKABLE", "Reservasi tidak dapat diambil.");
      return tx.reservation.update({ where: { id: row.id }, data: { status: "PICKED_UP", pickedUpAt: now, offlinePaymentConfirmed: true }, select: merchantSelect });
    });
  }
}
