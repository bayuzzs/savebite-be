import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client.js";

export function createPrismaClient(databaseUrl: string) {
  const url = new URL(databaseUrl);
  if (url.protocol !== "mysql:" || !url.hostname || !url.username || !url.pathname.slice(1)) {
    throw new Error("DATABASE_URL harus berupa mysql://user:password@host:port/database");
  }

  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    timezone: "+00:00",
    connectionLimit: 5,
  });
  return new PrismaClient({ adapter });
}

export type Database = ReturnType<typeof createPrismaClient>;
