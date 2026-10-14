import assert from "node:assert/strict";
import test from "node:test";
import type { OfferRepository } from "./offer.repository.js";
import { OfferService } from "./offer.service.js";

test("mengembalikan penawaran dengan waktu ISO dan data restoran", async () => {
  const now = new Date("2026-09-25T09:00:00.000Z");
  const repository: OfferRepository = {
    async findAvailable(receivedNow, limit) {
      assert.equal(receivedNow, now);
      assert.equal(limit, 11);
      return [{
        id: "offer-1",
        title: "Paket makan sore",
        description: null,
        allergenInfo: null,
        imageUrl: null,
        originalPriceRupiah: 28000,
        salePriceRupiah: 14000,
        quantity: 3,
        pickupStartAt: now,
        pickupEndAt: new Date("2026-09-25T10:00:00.000Z"),
        restaurant: { id: "restaurant-1", name: "Warung Contoh", address: "Batam" },
      }];
    },
    async findAvailableById() { return null; },
    async findPhoto() { return null; },
  };

  const result = await new OfferService(repository).listAvailable(10, undefined, now);
  assert.equal(result.data[0]?.pickupStartAt, now.toISOString());
  assert.equal(result.data[0]?.restaurant.name, "Warung Contoh");
});
