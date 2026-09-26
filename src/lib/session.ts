import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";

export const sessionMaxAgeMs = 7 * 24 * 60 * 60 * 1000;
export const hashSessionToken = (token: string) => createHash("sha256").update(token).digest("hex");
export function newSession() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + sessionMaxAgeMs) };
}
export function readSessionToken(req: Request) {
  const cookies = req.headers.cookie?.split(";") ?? [];
  const values = cookies.map((part) => part.trim()).filter((part) => part.startsWith("soresaji_session="));
  if (values.length !== 1) return undefined;
  const token = values[0]?.slice("soresaji_session=".length);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}
export function setSessionCookie(res: Response, token: string, production: boolean) {
  res.cookie("soresaji_session", token, { httpOnly: true, secure: production, sameSite: "lax", path: "/", maxAge: sessionMaxAgeMs });
}
export function clearSessionCookie(res: Response, production: boolean) {
  res.cookie("soresaji_session", "", { httpOnly: true, secure: production, sameSite: "lax", path: "/", maxAge: 0 });
}
