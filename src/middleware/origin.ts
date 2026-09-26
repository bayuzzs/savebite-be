import type { RequestHandler } from "express";
import { ApiError } from "../lib/api-error.js";

export function requireMutationOrigin(allowedOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin !== allowedOrigin) {
      next(new ApiError(403, "INVALID_ORIGIN", "Origin permintaan tidak diizinkan."));
      return;
    }
    next();
  };
}
