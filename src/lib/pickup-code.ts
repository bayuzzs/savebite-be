import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export class PickupCodeCrypto {
  private readonly key: Buffer;
  constructor(hexKey: string) {
    if (!/^[a-fA-F0-9]{64}$/.test(hexKey)) throw new Error("PICKUP_ENCRYPTION_KEY wajib 32-byte hex. Jalankan setup development atau konfigurasi secret production.");
    this.key = Buffer.from(hexKey, "hex");
  }
  create(reservationId: string) {
    const code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("");
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, nonce);
    cipher.setAAD(Buffer.from(reservationId));
    const ciphertext = Buffer.concat([cipher.update(code, "utf8"), cipher.final()]);
    return { pickupCodeHash: this.hash(reservationId, code),
      pickupCodeCiphertext: ["v1", nonce.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".") };
  }
  decrypt(reservationId: string, encoded: string) {
    const [version, nonce, tag, ciphertext] = encoded.split(".");
    if (version !== "v1" || !nonce || !tag || !ciphertext) throw new Error("Invalid encrypted pickup code");
    const decipher = createDecipheriv("aes-256-gcm", this.key, Buffer.from(nonce, "base64url"));
    decipher.setAAD(Buffer.from(reservationId));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  }
  verify(reservationId: string, code: string, hash: string) {
    if (!/^[a-f0-9]{64}$/.test(hash)) return false;
    return timingSafeEqual(Buffer.from(this.hash(reservationId, code), "hex"), Buffer.from(hash, "hex"));
  }
  private hash(reservationId: string, code: string) {
    return createHmac("sha256", this.key).update(`pickup-v1:${reservationId}:${code}`).digest("hex");
  }
}
