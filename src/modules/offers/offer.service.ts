import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import type { AvailableOffer, OfferCursor, OfferRepository } from "./offer.repository.js";

const cursorSchema = z.object({
  scope: z.literal("public-offers-v1"),
  pickupEndAt: z.iso.datetime(), id: z.uuid(),
}).strict();
function decodeCursor(value: string): OfferCursor {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("encoding");
    const decoded = Buffer.from(value, "base64url");
    if (decoded.toString("base64url") !== value) throw new Error("encoding");
    const cursor = cursorSchema.parse(JSON.parse(decoded.toString("utf8")));
    return { id: cursor.id, pickupEndAt: new Date(cursor.pickupEndAt) };
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Cursor penawaran tidak valid.");
  }
}
function encodeCursor(offer: AvailableOffer) {
  return Buffer.from(JSON.stringify({ scope: "public-offers-v1", pickupEndAt: offer.pickupEndAt.toISOString(), id: offer.id })).toString("base64url");
}
function serialize(offer: AvailableOffer) {
  const { photoMimeType, ...details } = offer;
  return { ...details, photoUrl: photoMimeType ? `/api/v1/offers/${offer.id}/photo` : null,
    pickupStartAt: offer.pickupStartAt.toISOString(), pickupEndAt: offer.pickupEndAt.toISOString() };
}
export class OfferService {
  constructor(private readonly repository: OfferRepository) {}
  async listAvailable(limit: number, cursor?: string, now = new Date()) {
    const offers = await this.repository.findAvailable(now, limit + 1, cursor ? decodeCursor(cursor) : undefined);
    const page = offers.slice(0, limit);
    const last = page.at(-1);
    return { data: page.map(serialize), meta: { nextCursor: offers.length > limit && last ? encodeCursor(last) : null } };
  }
  async getAvailable(id: string, now = new Date()) {
    const offer = await this.repository.findAvailableById(id, now);
    if (!offer) throw new ApiError(404, "OFFER_NOT_AVAILABLE", "Penawaran tidak tersedia.");
    return serialize(offer);
  }
  async getPhoto(id: string) {
    const photo = await this.repository.findPhoto(id);
    if (!photo) throw new ApiError(404, "NOT_FOUND", "Foto penawaran tidak ditemukan.");
    return photo;
  }
}
