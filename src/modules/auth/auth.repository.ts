import type { Database } from "../../lib/prisma.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../lib/api-error.js";

export const userSelect = { id: true, name: true, email: true, role: true } as const;
export type PublicUser = Prisma.UserGetPayload<{ select: typeof userSelect }>;
type SessionData = { tokenHash: string; expiresAt: Date };
export class AuthRepository {
  constructor(private readonly db: Database) {}
  findByEmail(email: string) { return this.db.user.findUnique({ where: { email } }); }
  register(data: { name: string; email: string; passwordHash: string }, session: SessionData, previousHash?: string) {
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { ...data, role: "BUYER" }, select: userSelect });
      if (previousHash) await tx.session.deleteMany({ where: { tokenHash: previousHash } });
      await tx.session.create({ data: { ...session, userId: user.id } });
      return user;
    });
  }
  login(userId: string, expectedPasswordHash: string, session: SessionData, previousHash?: string) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user || user.passwordHash !== expectedPasswordHash) throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau kata sandi salah.");
      if (previousHash) await tx.session.deleteMany({ where: { tokenHash: previousHash } });
      await tx.session.create({ data: { ...session, userId } });
      return { id: user.id, name: user.name, email: user.email, role: user.role };
    });
  }
  async findSession(tokenHash: string) {
    const session = await this.db.session.findUnique({ where: { tokenHash }, select: { expiresAt: true, user: { select: userSelect } } });
    return session && session.expiresAt > new Date() ? session.user : null;
  }
  async revoke(tokenHash: string) { await this.db.session.deleteMany({ where: { tokenHash } }); }
}
