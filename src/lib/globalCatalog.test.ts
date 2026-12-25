import { test } from "node:test";
import assert from "node:assert/strict";
import { globalFixture } from "../../scripts/fixtures/globalCatalog";
import { getCategoryCounts, getSaleSummary } from "./catalogStats";
import { createGlobalCatalog } from "./globalCatalog";
import { countTracked, createTcCatalog, wishlistTotal } from "./items";
import { formatAmount, getComparisonPrice, getPriceBadgeLabel, hasPriceDropped, isOnSale } from "./priceUtils";
import { makeItem } from "./testFixtures";

test("Global uses the ordered category tree and preserves scope, free products and localized links", () => {
  const jp = createGlobalCatalog(globalFixture("JPY"));
  assert.deepEqual(jp.categories.map((c) => c.id), ["9", "1"]);
  assert.deepEqual(getCategoryCounts(jp.items), { total: 3, byMain: { "1": 2, "9": 1 }, bySub: { "9/1": 1 } });
  assert.deepEqual(jp.items.map((i) => i.delivery), ["character", "account", "character"]);
  assert.equal(jp.items[1].subCategoryName, "一人乗り");
  assert.equal(jp.items[2].price, 0);
  assert.equal(isOnSale(jp.items[2]), false);
  assert.equal(jp.items[0].detailUrl, "https://store.finalfantasyxiv.com/ffxivstore/ja-jp/product/42?lang=ja-jp&currency=JPY");
});

test("first import shows explicit sales without inventing an earlier price", () => {
  const input = globalFixture();
  const [product] = input.products;
  input.products = Array.from({ length: 19 }, (_, i) => ({
    ...product, id: i + 1, skuId: `SALE-${i}`, salePrice: i ? 900 : 600,
  }));
  const { items } = createGlobalCatalog(input);
  assert.deepEqual(getSaleSummary(items), { count: 19, figure: "最高 −50%" });
  assert.equal(items.filter(isOnSale).length, 19);
  assert.equal(getPriceBadgeLabel(items[0]), "−50%");
  assert.equal(getComparisonPrice(items[0]), 1200);
  assert.deepEqual(items[0].priceHistory, [{ price: 600, date: input.crawledAt }]);
  assert.equal(hasPriceDropped(items[0]), false);
});

test("regular price drives badges through a changed discount, sale end and later price drop", () => {
  const input = globalFixture();
  const first = createGlobalCatalog(input);
  const repeat = createGlobalCatalog({ ...input, crawledAt: "2026-12-02T00:00:00Z" }, first);
  assert.deepEqual(repeat.items[0].priceHistory, first.items[0].priceHistory);
  input.products[0].salePrice = 960;
  const changed = createGlobalCatalog({ ...input, crawledAt: "2026-12-03T00:00:00Z" }, repeat);
  assert.equal(getPriceBadgeLabel(changed.items[0]), "−20%");
  input.products[0].salePrice = null;
  const ended = createGlobalCatalog({ ...input, crawledAt: "2026-12-04T00:00:00Z" }, changed);
  assert.equal(ended.items[0].promotion, false);
  assert.equal(getComparisonPrice(ended.items[0]), null);
  assert.equal(getSaleSummary(ended.items), null);
  assert.equal(getPriceBadgeLabel(ended.items[0]), null);
  input.products[0].price = 1100;
  const lower = createGlobalCatalog({ ...input, crawledAt: "2026-12-05T00:00:00Z" }, ended);
  assert.deepEqual(lower.items[0].priceHistory.map((entry) => entry.price), [1100, 1200, 960, 900]);
  assert.equal(hasPriceDropped(lower.items[0]), true);
  assert.equal(isOnSale(lower.items[0]), false);
  assert.equal(first.items[0].price, 900);
});

test("ownership follows the store and product while the total and history follow the currency", () => {
  const tc = createTcCatalog({ crawledAt: "", totalItems: 1, items: [makeItem({ id: "42", prices: [350] })] });
  const us = createGlobalCatalog(globalFixture());
  const jp = createGlobalCatalog(globalFixture("JPY"));
  const saved = new Set(["42", "delisted", "global:42", "global:73", "global:85"]);
  assert.deepEqual(us.items.map((i) => i.id), jp.items.map((i) => i.id));
  assert.equal(countTracked(tc.market, saved), 2);
  assert.equal(countTracked(us.market, saved), 3);
  assert.equal(countTracked(jp.market, saved), 3);
  assert.equal(wishlistTotal(tc, saved), 350);
  assert.equal(wishlistTotal(us, saved), 2899);
  assert.equal(wishlistTotal(jp, saved), 3700);
  assert.throws(() => createGlobalCatalog(globalFixture("JPY"), us), /same currency/);
});

test("a language change within EUR updates labels and links without splitting price history", () => {
  const input = globalFixture();
  input.market = { store: "global", lang: "en-gb", currency: "EUR" };
  for (const row of input.products) row.currency = "EUR";
  const english = createGlobalCatalog(input);

  input.market = { store: "global", lang: "fr-fr", currency: "EUR" };
  input.crawledAt = "2026-12-02T00:00:00Z";
  input.products[0].name = "Manteau de l'aube";
  input.categories[1].name = "Vêtements";
  const french = createGlobalCatalog(input, english);
  const [coat] = french.items;
  assert.equal(coat.id, english.items[0].id);
  assert.equal(coat.name, "Manteau de l'aube");
  assert.equal(coat.mainCategoryName, "Vêtements");
  assert.equal(coat.detailUrl, "https://store.finalfantasyxiv.com/ffxivstore/fr-fr/product/42?lang=fr-fr&currency=EUR");
  assert.deepEqual(coat.priceHistory, [{ price: 900, date: english.crawledAt }]);
});

test("rejects duplicate and reassigned identities, unknown categories and invalid quotes", () => {
  const input = globalFixture();
  const first = createGlobalCatalog(input);
  const [coat, ride] = input.products;
  for (const product of [{ ...coat, id: 22 }, { ...coat, skuId: "OTHER" }]) {
    assert.throws(() => createGlobalCatalog({ ...input, products: [product] }, first), /identity/);
  }
  assert.throws(() => createGlobalCatalog({ ...input, products: [coat, coat] }), /identity/);
  assert.throws(() => createGlobalCatalog({ ...input, products: [coat, { ...ride, skuId: coat.skuId }] }), /identity/);
  assert.throws(() => createGlobalCatalog({ ...input, products: [{ ...coat, subCategoryId: 1 }] }), /category/);
  for (const changes of [{ currency: "JPY" } as const, { price: 1.5 }, { salePrice: -1 }, { salePrice: 1201 }]) {
    assert.throws(() => createGlobalCatalog({ ...input, products: [{ ...coat, ...changes }] }), /price/);
  }
});

test("prices use minor units, including a sale reduced to zero", () => {
  const input = globalFixture();
  input.products[0].salePrice = 0;
  const [item] = createGlobalCatalog(input).items;
  assert.equal(item.price, 0);
  assert.equal(getPriceBadgeLabel(item), "−100%");
  assert.equal(formatAmount(0, "USD"), "0.00");
  assert.equal(formatAmount(403, "GBP"), "4.03");
  assert.equal(formatAmount(123400, "EUR"), "1,234.00");
  assert.equal(formatAmount(1234, "JPY"), "1,234");
  assert.equal(formatAmount(1234, "crystal"), "1,234");
});
