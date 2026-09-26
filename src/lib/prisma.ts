import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client.js";
import { readFileSync } from "node:fs";
import { loadDatabaseSecurity, isLoopbackDatabase } from "../config/database-security.js";

export function createPrismaClient(databaseUrl: string, security = loadDatabaseSecurity()) {
  const url = new URL(databaseUrl);
  if (url.protocol !== "mysql:" || !url.hostname || !url.username || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL harus berupa mysql://user:password@host:port/database");
  }
  if (url.search) throw new Error("DATABASE_URL query tidak didukung. Gunakan DATABASE_TLS/DATABASE_TLS_CA_FILE/DATABASE_SERVER_PUBLIC_KEY_FILE.");
  if (process.env.NODE_ENV === "production" && !security.DATABASE_TLS &&
      (!isLoopbackDatabase(url.hostname) || !security.DATABASE_SERVER_PUBLIC_KEY_FILE)) {
    throw new Error("Production memerlukan TLS DB terverifikasi; loopback tanpa TLS memerlukan pinned public key.");
  }
  let ca: string | undefined;
  let publicKey: string | undefined;
  try {
    if (security.DATABASE_TLS_CA_FILE) ca = readFileSync(security.DATABASE_TLS_CA_FILE, "utf8");
    if (security.DATABASE_SERVER_PUBLIC_KEY_FILE) publicKey = readFileSync(security.DATABASE_SERVER_PUBLIC_KEY_FILE, "utf8");
  } catch { throw new Error("Konfigurasi sertifikat/public key database tidak dapat dibaca. Periksa file terkontrol."); }
  if (publicKey && !publicKey.includes("-----BEGIN PUBLIC KEY-----") && !publicKey.includes("-----BEGIN RSA PUBLIC KEY-----")) {
    throw new Error("Pinned public key database harus PEM RSA yang dipercaya.");
  }

  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    timezone: "+00:00",
    connectionLimit: 5,
    ssl: security.DATABASE_TLS ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) } : false,
    ...(publicKey ? { cachingRsaPublicKey: publicKey, rsaPublicKey: publicKey } : {}),
    allowPublicKeyRetrieval: false,
  });
  return new PrismaClient({ adapter });
}

export type Database = ReturnType<typeof createPrismaClient>;
