import type { RequestHandler } from "express";

export function rateLimit(max: number, windowMs: number): RequestHandler {
  const buckets = new Map<string, { count: number; until: number }>();
  return (req, res, next) => {
    const now = Date.now();
    // Bounded memory even when many client addresses appear; do not trust forwarded headers.
    for (const [key, value] of buckets) if (value.until <= now) buckets.delete(key);
    const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= 10000) {
        res.set("Retry-After", "60").status(429).json({ error: { code: "RATE_LIMITED", message: "Terlalu banyak permintaan. Coba kembali nanti." } });
        return;
      }
      bucket = { count: 0, until: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count++;
    if (bucket.count > max) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((bucket.until - now) / 1000))))
        .status(429).json({ error: { code: "RATE_LIMITED", message: "Terlalu banyak percobaan. Coba kembali nanti." } });
      return;
    }
    next();
  };
}
