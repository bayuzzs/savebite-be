import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/api-error.js";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Rute tidak ditemukan." } });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    const isPhotoUpload = !!req.is("multipart/form-data");
    res.status(413).json({ error: isPhotoUpload
      ? { code: "PHOTO_TOO_LARGE", message: "Foto maksimal 2 MB." }
      : { code: "VALIDATION_ERROR", message: "Body permintaan terlalu besar." } });
    return;
  }
  if (error instanceof SyntaxError && "type" in error && error.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "INVALID_JSON", message: "Body JSON tidak valid." } });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: "Parameter permintaan tidak valid.", details: error.flatten() },
    });
    return;
  }

  console.error("Unhandled API error", error instanceof Error ? error.name : "UnknownError");
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." } });
};
