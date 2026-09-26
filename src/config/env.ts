import { z } from "zod";
import { isIP } from "node:net";
import { databaseSecuritySchema, isLoopbackDatabase } from "./database-security.js";

function isTrustedProxy(value: string) {
  if (value === "loopback") return true;
  const parts = value.split("/");
  const address = parts[0] ?? "";
  const version = isIP(address);
  if (!version || parts.length > 2 || address === "0.0.0.0" || address === "::") return false;
  if (parts.length === 1) return true;
  const bits = parts[1] ?? "";
  return /^\d+$/.test(bits) && Number(bits) > 0 && Number(bits) <= (version === 4 ? 32 : 128);
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url().startsWith("mysql://").refine((value) => !new URL(value).search,
    "DATABASE_URL query tidak didukung; gunakan DATABASE_TLS/DATABASE_TLS_CA_FILE/DATABASE_SERVER_PUBLIC_KEY_FILE."),
  CORS_ORIGIN: z.url().default("http://localhost:3000").refine((value) => {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      url.pathname === "/" && !url.search && !url.hash;
  }, "CORS_ORIGIN harus origin HTTP(S) tanpa path/query/credentials.").transform((value) => new URL(value).origin),
  PICKUP_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/),
  TRUST_PROXY: z.string().default("").transform((value) => value.trim() ? value.split(",").map((entry) => entry.trim()) : [])
    .refine((values) => values.every(isTrustedProxy), "TRUST_PROXY hanya literal IP/CIDR terbatas atau loopback; bukan true/angka/wildcard."),
}).and(databaseSecuritySchema).superRefine((value, ctx) => {
  if (value.NODE_ENV === "production") {
    if (!value.CORS_ORIGIN.startsWith("https://")) ctx.addIssue({ code: "custom", path: ["CORS_ORIGIN"], message: "Production membutuhkan origin HTTPS." });
    const url = new URL(value.DATABASE_URL);
    if (!value.DATABASE_TLS && (!isLoopbackDatabase(url.hostname) || !value.DATABASE_SERVER_PUBLIC_KEY_FILE)) {
      ctx.addIssue({ code: "custom", path: ["DATABASE_TLS"], message: "Production membutuhkan TLS untuk DB non-loopback; loopback tanpa TLS wajib pinned public key." });
    }
    if (!url.password || decodeURIComponent(url.password) === "soresaji_dev_only") ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "Production membutuhkan kredensial DB tersendiri." });
  }
});

export function loadEnv(source: NodeJS.ProcessEnv = process.env) {
  return envSchema.parse(source);
}
