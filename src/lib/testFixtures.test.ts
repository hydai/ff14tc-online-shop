import { test } from "node:test";
import assert from "node:assert/strict";
import { makeItem } from "./testFixtures";

test("makeItem dates a long history with ISO dates, one day apart, newest first", () => {
  const { priceHistory } = makeItem({ prices: Array.from({ length: 40 }, (_, i) => 100 + i) });

  assert.equal(priceHistory.length, 40);
  assert.equal(priceHistory[0].date, "2026-12-18T00:00:00.000Z");
  priceHistory.forEach(({ date }, i) => {
    assert.match(date, /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/);
    if (i > 0) assert.equal(Date.parse(priceHistory[i - 1].date) - Date.parse(date), 24 * 60 * 60 * 1000);
  });
});
