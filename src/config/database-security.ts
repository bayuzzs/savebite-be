import { z } from "zod";

export const databaseSecuritySchema = z.object({
  DATABASE_TLS: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  DATABASE_TLS_CA_FILE: z.string().min(1).optional(),
  DATABASE_SERVER_PUBLIC_KEY_FILE: z.string().min(1).optional(),
}).refine((value) => !value.DATABASE_TLS_CA_FILE || value.DATABASE_TLS,
  { path: ["DATABASE_TLS_CA_FILE"], message: "DATABASE_TLS_CA_FILE memerlukan DATABASE_TLS=true." });

export function isLoopbackDatabase(host: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}
export function loadDatabaseSecurity(source: NodeJS.ProcessEnv = process.env) {
  return databaseSecuritySchema.parse(source);
}
