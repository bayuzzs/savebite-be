import express, { type Request as ExpressRequest, type Response } from "express";
import { ApiError } from "./api-error.js";

export const PHOTO_LIMIT_BYTES = 2 * 1024 * 1024;
export const parseMultipartOffer = express.raw({ type: "multipart/form-data", limit: "3mb" });
export type OfferPhoto = { data: Uint8Array<ArrayBuffer>; mimeType: "image/jpeg" | "image/png" | "image/webp" };

function detectedMime(data: Uint8Array): OfferPhoto["mimeType"] | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && Buffer.from(data.subarray(0, 8)).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data.length >= 12 && Buffer.from(data.subarray(0, 4)).toString() === "RIFF" && Buffer.from(data.subarray(8, 12)).toString() === "WEBP") return "image/webp";
  return null;
}

export async function offerPayload(req: ExpressRequest): Promise<{ fields: unknown; photo?: OfferPhoto; removePhoto: boolean }> {
  if (!req.is("multipart/form-data")) return { fields: req.body, removePhoto: false };
  if (!Buffer.isBuffer(req.body)) throw new ApiError(400, "VALIDATION_ERROR", "Form unggahan foto tidak valid.");
  let form: FormData;
  try {
    form = await new Request("http://localhost/", {
      method: "POST", headers: { "Content-Type": req.get("Content-Type") || "" }, body: new Uint8Array(req.body).buffer,
    }).formData();
  } catch { throw new ApiError(400, "VALIDATION_ERROR", "Form unggahan foto tidak valid."); }

  const fields: Record<string, unknown> = {};
  let photo: OfferPhoto | undefined;
  let removePhoto = false;
  let count = 0;
  for (const [key, value] of form.entries()) {
    if (++count > 16) throw new ApiError(400, "VALIDATION_ERROR", "Terlalu banyak field pada penawaran.");
    if (key === "photo") {
      if (photo || !(value instanceof File) || value.size === 0) throw new ApiError(400, "VALIDATION_ERROR", "Pilih satu foto yang valid.");
      if (value.size > PHOTO_LIMIT_BYTES) throw new ApiError(413, "PHOTO_TOO_LARGE", "Foto maksimal 2 MB.");
      const data = new Uint8Array(await value.arrayBuffer());
      const mimeType = detectedMime(data);
      if (!mimeType || value.type !== mimeType) throw new ApiError(400, "VALIDATION_ERROR", "Foto harus JPEG, PNG, atau WebP yang valid.");
      photo = { data, mimeType };
      continue;
    }
    if (typeof value !== "string") throw new ApiError(400, "VALIDATION_ERROR", "Field penawaran tidak valid.");
    if (key === "removePhoto") {
      if (removePhoto || value !== "true") throw new ApiError(400, "VALIDATION_ERROR", "Pilihan hapus foto tidak valid.");
      removePhoto = true;
      continue;
    }
    if (Object.hasOwn(fields, key)) throw new ApiError(400, "VALIDATION_ERROR", "Field penawaran ganda.");
    fields[key] = ["originalPriceRupiah", "salePriceRupiah", "quantity"].includes(key) ? Number(value)
      : (["description", "imageUrl"].includes(key) && value === "" ? null : value);
  }
  if (photo && removePhoto) throw new ApiError(400, "VALIDATION_ERROR", "Pilih unggah atau hapus foto, bukan keduanya.");
  return { fields, photo, removePhoto };
}

export function sendOfferPhoto(res: Response, photo: { photoData: Uint8Array | null; photoMimeType: string | null }, isPublic: boolean) {
  if (!photo.photoData || !photo.photoMimeType) throw new ApiError(404, "NOT_FOUND", "Foto penawaran tidak ditemukan.");
  res.set("Content-Type", photo.photoMimeType);
  res.set("Cache-Control", isPublic ? "public, max-age=3600" : "private, no-store");
  res.set("Cross-Origin-Resource-Policy", "cross-origin");
  res.send(Buffer.from(photo.photoData));
}
