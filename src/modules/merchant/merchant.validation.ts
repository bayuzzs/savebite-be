import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";

export const offerStatuses = ["DRAFT", "PUBLISHED", "SOLD_OUT", "EXPIRED", "WITHDRAWN"] as const;
const fields = {
  title: z.string().trim().min(1).max(191),
  description: z.string().trim().max(2000).nullable().optional(),
  allergenInfo: z.string().trim().min(1).max(1000),
  imageUrl: z.url().max(2048).startsWith("https://").nullable().optional(),
  originalPriceRupiah: z.number().int().min(1).max(10000000),
  salePriceRupiah: z.number().int().min(1).max(10000000),
  quantity: z.number().int().min(1).max(10000),
  pickupStartAt: z.iso.datetime().transform((value) => new Date(value)),
  pickupEndAt: z.iso.datetime().transform((value) => new Date(value)),
};
export const createOfferSchema = z.object({ restaurantId: z.uuid(), ...fields }).strict();
export const patchOfferSchema = z.object(fields).partial().strict().refine((value) => Object.keys(value).length > 0, "Minimal satu field diperlukan.");
export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type PatchOfferInput = z.infer<typeof patchOfferSchema>;
export function validateOfferValues(value: { originalPriceRupiah: number; salePriceRupiah: number; pickupStartAt: Date; pickupEndAt: Date }) {
  if (value.originalPriceRupiah <= value.salePriceRupiah || value.pickupStartAt >= value.pickupEndAt) {
    throw new ApiError(400, "VALIDATION_ERROR", "Harga normal harus lebih tinggi dari harga jual dan awal pengambilan harus sebelum akhir.");
  }
}
