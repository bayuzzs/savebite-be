import { Router } from "express";
import { z } from "zod";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "../../lib/session.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { currentUser, requireSession } from "./auth.middleware.js";
import type { AuthService } from "./auth.service.js";

export const emailSchema = z.string().trim().toLowerCase().email().max(191);
export const passwordSchema = z.string().min(12).max(128);
const registerSchema = z.object({ name: z.string().trim().min(2).max(100), email: emailSchema, password: passwordSchema }).strict();
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) }).strict();
export function createAuthRouter(service: AuthService, production: boolean) {
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  const attempts = rateLimit(20, 15 * 60 * 1000);
  router.post("/register", attempts, async (req, res) => {
    const result = await service.register(registerSchema.parse(req.body), readSessionToken(req));
    setSessionCookie(res, result.token, production);
    res.status(201).json({ data: result.user });
  });
  router.post("/login", attempts, async (req, res) => {
    const result = await service.login(loginSchema.parse(req.body), readSessionToken(req));
    setSessionCookie(res, result.token, production);
    res.json({ data: result.user });
  });
  router.post("/logout", async (req, res) => {
    await service.logout(readSessionToken(req));
    clearSessionCookie(res, production);
    res.status(204).end();
  });
  router.get("/me", requireSession(service), (_req, res) => res.json({ data: currentUser(res) }));
  return router;
}
