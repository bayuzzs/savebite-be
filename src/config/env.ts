import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url().startsWith("mysql://"),
  CORS_ORIGIN: z.url().default("http://localhost:3000").refine((value) => {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
      url.pathname === "/" && !url.search && !url.hash;
  }, "CORS_ORIGIN harus origin HTTP(S) tanpa path/query/credentials.").transform((value) => new URL(value).origin),
  PICKUP_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
}).superRefine((value, ctx) => {
  if (value.NODE_ENV === "production") {
    if (!value.PICKUP_ENCRYPTION_KEY) ctx.addIssue({ code: "custom", path: ["PICKUP_ENCRYPTION_KEY"], message: "Kunci pickup 32-byte wajib pada production." });
    if (!value.CORS_ORIGIN.startsWith("https://")) ctx.addIssue({ code: "custom", path: ["CORS_ORIGIN"], message: "Production membutuhkan origin HTTPS." });
    const url = new URL(value.DATABASE_URL);
    if (!url.password || decodeURIComponent(url.password) === "soresaji_dev_only") ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "Production membutuhkan kredensial DB tersendiri." });
  }
});

export function loadEnv(source: NodeJS.ProcessEnv = process.env) {
  return envSchema.parse(source);
}
