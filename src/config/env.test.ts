import assert from "node:assert/strict";
import test from "node:test";
import { loadEnv } from "./env.js";

test("menerima URL MySQL dan menolak URL PostgreSQL", () => {
  const config = loadEnv({ DATABASE_URL: "mysql://user:password@localhost:3307/soresaji", PICKUP_ENCRYPTION_KEY: "1".repeat(64) });
  assert.equal(config.DATABASE_URL, "mysql://user:password@localhost:3307/soresaji");
  assert.equal(config.PORT, 4000);

  assert.throws(() => loadEnv({ DATABASE_URL: "postgresql://user:password@localhost:5432/soresaji" }));
});
