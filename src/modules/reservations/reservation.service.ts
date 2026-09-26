import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import type { PickupCodeCrypto } from "../../lib/pickup-code.js";
import { effectiveReservationStatus, ReservationRepository, type ReservationRecord, type ReservationCursor } from "./reservation.repository.js";
import type { ReservationInput, ReservationList } from "./reservation.validation.js";

const cursorSchema = z.object({ scope: z.enum(["buyer-reservations-v1", "merchant-reservations-v1"]), actor: z.uuid(),
  restaurantId: z.uuid().nullable(), status: z.string().nullable(), reservedAt: z.iso.datetime(), id: z.uuid() }).strict();
function decodeCursor(value: string, actor: string, merchant: boolean, query: ReservationList): ReservationCursor {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("encoding");
    const bytes = Buffer.from(value, "base64url");
    if (bytes.toString("base64url") !== value) throw new Error("encoding");
    const cursor = cursorSchema.parse(JSON.parse(bytes.toString("utf8")));
    if (cursor.scope !== (merchant ? "merchant-reservations-v1" : "buyer-reservations-v1") || cursor.actor !== actor ||
      cursor.restaurantId !== (query.restaurantId ?? null) || cursor.status !== (query.status ?? null)) throw new Error("filter");
    return { id: cursor.id, reservedAt: new Date(cursor.reservedAt) };
  } catch { throw new ApiError(400, "VALIDATION_ERROR", "Cursor atau filter reservasi tidak valid."); }
}
function serialize(row: ReservationRecord, now: Date) {
  return { id: row.id, offerId: row.offerId, offerTitle: row.offerTitle,
    restaurant: { id: row.restaurantId, name: row.restaurantName, address: row.restaurantAddress },
    quantity: row.quantity, unitPriceRupiah: row.unitPriceRupiah, totalPriceRupiah: row.totalPriceRupiah,
    status: effectiveReservationStatus(row, now), cancellationReason: row.cancellationReason,
    pickupDeadlineAt: row.pickupDeadlineAt.toISOString(), reservedAt: row.reservedAt.toISOString(),
    pickedUpAt: row.pickedUpAt?.toISOString() ?? null, paymentMethod: "PAY_AT_PICKUP" as const,
    offlinePaymentConfirmed: row.offlinePaymentConfirmed };
}
export class ReservationService {
  constructor(private readonly repository: ReservationRepository, private readonly crypto: PickupCodeCrypto) {}
  private buyer(row: ReservationRecord, now = new Date()) {
    return { ...serialize(row, now), pickupCode: effectiveReservationStatus(row, now) === "RESERVED" && row.pickupCodeCiphertext ?
      this.crypto.decrypt(row.id, row.pickupCodeCiphertext) : null };
  }
  private merchant(row: ReservationRecord, now = new Date()) { return { ...serialize(row, now), buyerName: row.buyer.name }; }
  async list(userId: string, merchant: boolean, query: ReservationList, now = new Date()) {
    if (merchant && query.restaurantId) await this.repository.requireRestaurant(userId, query.restaurantId);
    const rows = await this.repository.list(userId, merchant, query, now, query.cursor ? decodeCursor(query.cursor, userId, merchant, query) : undefined);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const nextCursor = rows.length > query.limit && last ? Buffer.from(JSON.stringify({
      scope: merchant ? "merchant-reservations-v1" : "buyer-reservations-v1", actor: userId,
      restaurantId: query.restaurantId ?? null, status: query.status ?? null, reservedAt: last.reservedAt.toISOString(), id: last.id,
    })).toString("base64url") : null;
    return { data: page.map((row) => merchant ? this.merchant(row, now) : this.buyer(row, now)), meta: { nextCursor } };
  }
  async getBuyer(userId: string, id: string) { return this.buyer(await this.repository.getBuyer(userId, id)); }
  async reserve(userId: string, key: string, input: ReservationInput) {
    const result = await this.repository.reserve(userId, key, input, this.crypto);
    return { data: this.buyer(result.row), created: result.created };
  }
  async pickup(userId: string, id: string, code: string) { return this.merchant(await this.repository.pickup(userId, id, code, this.crypto)); }
}
