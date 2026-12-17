import { test } from "node:test";
import assert from "node:assert/strict";
import { getPriceBadgeLabel, hasPriceChanged } from "./priceUtils";
import { makeItem } from "./testFixtures";

test("hasPriceChanged compares with the previous entry", () => {
  assert.equal(hasPriceChanged(makeItem()), false);
  assert.equal(hasPriceChanged(makeItem({ prices: [360, 360] })), false);
  assert.equal(hasPriceChanged(makeItem({ prices: [252, 360] })), true);
  assert.equal(hasPriceChanged(makeItem({ prices: [360, 300] })), true);
  assert.equal(hasPriceChanged(makeItem({ prices: [999, 1000] })), true);
});

test("getPriceBadgeLabel labels drops and increases, and skips 0%", () => {
  assert.equal(getPriceBadgeLabel(makeItem({ prices: [252, 360] })), "−30%");
  assert.equal(getPriceBadgeLabel(makeItem({ prices: [360, 300] })), "↑ +20%");
  assert.equal(getPriceBadgeLabel(makeItem()), null);
  assert.equal(getPriceBadgeLabel(makeItem({ prices: [360, 360] })), null);
  assert.equal(getPriceBadgeLabel(makeItem({ prices: [999, 1000] })), null);
});
