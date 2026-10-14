import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import type { OfferPhoto } from "../../lib/offer-photo.js";
import { effectiveStatus, MerchantRepository, type MerchantFilter, type MerchantOffer, type MerchantCursor } from "./merchant.repository.js";
import { validateOfferValues, type CreateOfferInput, type PatchOfferInput } from "./merchant.validation.js";

function serialize(offer: MerchantOffer, now: Date) {
  const { photoMimeType, ...details } = offer;
  return { ...details, photoUrl: photoMimeType ? `/api/v1/merchant/offers/${offer.id}/photo` : null, status: effectiveStatus(offer, now),
    pickupStartAt: offer.pickupStartAt.toISOString(), pickupEndAt: offer.pickupEndAt.toISOString(),
    safetyConfirmedAt: offer.safetyConfirmedAt?.toISOString() ?? null,
    createdAt: offer.createdAt.toISOString(), updatedAt: offer.updatedAt.toISOString() };
}
const cursorSchema = z.object({ scope: z.literal("merchant-offers-v1"), actor: z.uuid(), restaurantId: z.uuid().nullable(),
  status: z.string().nullable(), createdAt: z.iso.datetime(), id: z.uuid() }).strict();
function decodeCursor(value: string, actor: string, filter: MerchantFilter): MerchantCursor {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("encoding");
    const decoded = Buffer.from(value, "base64url");
    if (decoded.toString("base64url") !== value) throw new Error("encoding");
    const parsed = cursorSchema.parse(JSON.parse(decoded.toString("utf8")));
    if (parsed.actor !== actor || parsed.restaurantId !== (filter.restaurantId ?? null) || parsed.status !== (filter.status ?? null)) throw new Error("filter");
    return { id: parsed.id, createdAt: new Date(parsed.createdAt) };
  } catch { throw new ApiError(400, "VALIDATION_ERROR", "Cursor atau filter penawaran tidak valid."); }
}
export class MerchantService {
  constructor(private readonly repository: MerchantRepository) {}
  listRestaurants(userId: string) { return this.repository.listRestaurants(userId); }
  async listOffers(userId: string, query: MerchantFilter & { limit: number; cursor?: string }, now = new Date()) {
    if (query.restaurantId) await this.repository.requireRestaurant(userId, query.restaurantId);
    const rows = await this.repository.listOffers(userId, query, now, query.limit + 1, query.cursor ? decodeCursor(query.cursor, userId, query) : undefined);
    const page = rows.slice(0, query.limit);
    const last = page.at(-1);
    const nextCursor = rows.length > query.limit && last ? Buffer.from(JSON.stringify({ scope: "merchant-offers-v1", actor: userId,
      restaurantId: query.restaurantId ?? null, status: query.status ?? null, createdAt: last.createdAt.toISOString(), id: last.id })).toString("base64url") : null;
    return { data: page.map((row) => serialize(row, now)), meta: { nextCursor } };
  }
  async getOffer(userId: string, id: string) { return serialize(await this.repository.getOffer(userId, id), new Date()); }
  async getPhoto(userId: string, id: string) {
    const photo = await this.repository.getPhoto(userId, id);
    if (!photo) throw new ApiError(404, "NOT_FOUND", "Foto penawaran tidak ditemukan.");
    return photo;
  }
  async createOffer(userId: string, input: CreateOfferInput, photo?: OfferPhoto) {
    await this.repository.requireRestaurant(userId, input.restaurantId);
    if (photo && input.imageUrl) throw new ApiError(400, "VALIDATION_ERROR", "Pilih unggah foto atau URL, bukan keduanya.");
    validateOfferValues(input);
    return serialize(await this.repository.createOffer({ ...input, description: input.description ?? null,
      imageUrl: input.imageUrl ?? null, photoData: photo?.data ?? null, photoMimeType: photo?.mimeType ?? null,
      status: "DRAFT", safetyConfirmedAt: null }), new Date());
  }
  async patchOffer(userId: string, id: string, input: PatchOfferInput, photo?: OfferPhoto, removePhoto = false) {
    if (!Object.keys(input).length && !photo && !removePhoto) throw new ApiError(400, "VALIDATION_ERROR", "Minimal satu perubahan diperlukan.");
    if ((photo || removePhoto) && input.imageUrl) throw new ApiError(400, "VALIDATION_ERROR", "Pilih unggah foto atau URL, bukan keduanya.");
    const row = await this.repository.mutateOffer(userId, id, (offer) => {
      if (offer.status !== "DRAFT") throw new ApiError(409, "OFFER_NOT_EDITABLE", "Hanya draf yang dapat diubah.");
      validateOfferValues({ ...offer, ...input });
      return { ...input, ...(photo ? { imageUrl: null, photoData: photo.data, photoMimeType: photo.mimeType }
        : removePhoto ? { imageUrl: null, photoData: null, photoMimeType: null }
        : input.imageUrl !== undefined ? { photoData: null, photoMimeType: null } : {}) };
    });
    return serialize(row, new Date());
  }
  async publishOffer(userId: string, id: string) {
    const row = await this.repository.mutateOffer(userId, id, (offer) => {
      const now = new Date();
      if (effectiveStatus(offer, now) === "PUBLISHED") return null;
      if (offer.status !== "DRAFT" || offer.quantity <= 0 || offer.originalPriceRupiah <= offer.salePriceRupiah ||
          offer.salePriceRupiah <= 0 || offer.pickupStartAt >= offer.pickupEndAt || offer.pickupEndAt <= now || !offer.allergenInfo?.trim()) {
        throw new ApiError(409, "OFFER_NOT_PUBLISHABLE", "Penawaran belum memenuhi syarat penerbitan.");
      }
      return { status: "PUBLISHED", safetyConfirmedAt: now };
    });
    return serialize(row, new Date());
  }
  async withdrawOffer(userId: string, id: string, reason: string) {
    return serialize(await this.repository.withdrawOffer(userId, id, reason), new Date());
  }
}
