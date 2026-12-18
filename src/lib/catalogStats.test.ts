import { test } from "node:test";
import assert from "node:assert/strict";
import { getCategoryCounts, getSaleSummary, subCountKey } from "./catalogStats";
import { makeItem } from "./testFixtures";

test("getCategoryCounts keys sub-categories by main and sub id", () => {
  const counts = getCategoryCounts([
    makeItem({ mainCategoryId: "1", subCategoryId: "1" }),
    makeItem({ mainCategoryId: "1", subCategoryId: "1" }),
    makeItem({ mainCategoryId: "2", subCategoryId: "1" }),
    makeItem({ mainCategoryId: "2", subCategoryId: "" }),
  ]);
  assert.equal(counts.total, 4);
  assert.deepEqual(counts.byMain, { "1": 2, "2": 2 });
  assert.deepEqual(counts.bySub, { [subCountKey("1", "1")]: 2, [subCountKey("2", "1")]: 1 });
});

test("an empty item list has no counts and no sale", () => {
  assert.deepEqual(getCategoryCounts([]), { total: 0, byMain: {}, bySub: {} });
  assert.equal(getSaleSummary([]), null);
});

test("getSaleSummary is null when nothing dropped", () => {
  assert.equal(getSaleSummary([makeItem(), makeItem({ prices: [120, 100] }), makeItem({ prices: [100, 100] })]), null);
});

test("getSaleSummary shows one figure when every drop rounds to the same percent", () => {
  const items = [makeItem({ prices: [700, 1000] }), makeItem({ prices: [704, 1000] }), makeItem({ prices: [696, 1000] }), makeItem()];
  assert.deepEqual(getSaleSummary(items), { count: 3, figure: "−30%" });
});

test("getSaleSummary shows the largest drop when drops differ", () => {
  assert.deepEqual(getSaleSummary([makeItem({ prices: [700, 1000] }), makeItem({ prices: [500, 1000] })]), { count: 2, figure: "最高 −50%" });
});

// An increase is a change too, but not a sale: it must not count, nor set the largest figure.
test("getSaleSummary counts only the drops when prices also went up", () => {
  const items = [makeItem({ prices: [700, 1000] }), makeItem({ prices: [2000, 1000] }), makeItem({ prices: [500, 1000] })];
  assert.deepEqual(getSaleSummary(items), { count: 2, figure: "最高 −50%" });
});

test("getSaleSummary shows one figure when the drops agree, whatever went up", () => {
  const items = [makeItem({ prices: [700, 1000] }), makeItem({ prices: [2000, 1000] }), makeItem({ prices: [700, 1000] })];
  assert.deepEqual(getSaleSummary(items), { count: 2, figure: "−30%" });
});
