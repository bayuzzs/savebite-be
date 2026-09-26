import type { RequestHandler, Response } from "express";
import { ApiError } from "../../lib/api-error.js";
import { readSessionToken } from "../../lib/session.js";
import type { PublicUser } from "./auth.repository.js";
import type { AuthService } from "./auth.service.js";

export function requireSession(service: AuthService): RequestHandler {
  return async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.locals.user = await service.currentUser(readSessionToken(req));
    next();
  };
}
export const requireMerchant: RequestHandler = (_req, res, next) => {
  if (currentUser(res).role !== "MERCHANT") throw new ApiError(403, "FORBIDDEN", "Akses hanya untuk mitra.");
  next();
};
export const currentUser = (res: Response): PublicUser => res.locals.user as PublicUser;
