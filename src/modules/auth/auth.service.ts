import { Prisma } from "../../generated/prisma/client.js";
import { ApiError } from "../../lib/api-error.js";
import { dummyPasswordHash, hashPassword, verifyPassword } from "../../lib/password.js";
import { hashSessionToken, newSession } from "../../lib/session.js";
import { AuthRepository } from "./auth.repository.js";

export class AuthService {
  constructor(private readonly repository: AuthRepository) {}
  async register(input: { name: string; email: string; password: string }, previousToken?: string) {
    const session = newSession();
    try {
      const user = await this.repository.register({ name: input.name, email: input.email, passwordHash: await hashPassword(input.password) },
        { tokenHash: session.tokenHash, expiresAt: session.expiresAt }, previousToken ? hashSessionToken(previousToken) : undefined);
      return { user, token: session.token };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ApiError(409, "EMAIL_IN_USE", "Email sudah digunakan.");
      throw error;
    }
  }
  async login(input: { email: string; password: string }, previousToken?: string) {
    const account = await this.repository.findByEmail(input.email);
    const valid = await verifyPassword(input.password, account?.passwordHash ?? dummyPasswordHash);
    if (!account || !valid) throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau kata sandi salah.");
    const session = newSession();
    const user = await this.repository.login(account.id, account.passwordHash,
      { tokenHash: session.tokenHash, expiresAt: session.expiresAt }, previousToken ? hashSessionToken(previousToken) : undefined);
    return { user, token: session.token };
  }
  async currentUser(token?: string) {
    const user = token ? await this.repository.findSession(hashSessionToken(token)) : null;
    if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Silakan masuk terlebih dahulu.");
    return user;
  }
  async logout(token?: string) { if (token) await this.repository.revoke(hashSessionToken(token)); }
}
