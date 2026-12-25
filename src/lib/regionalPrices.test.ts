import { test } from "node:test";
import assert from "node:assert/strict";
import { globalFixture } from "../../scripts/fixtures/globalCatalog";
import { createGlobalCatalog } from "./globalCatalog";
import {
  approximateYen, indexQuotes, localizeCatalog, matchesName, normalizeSearch, parseRate, wishlistPrices,
} from "./regionalPrices";

function fixtures() {
  const jp = createGlobalCatalog(globalFixture("JPY"));
  const us = createGlobalCatalog(globalFixture("USD"));
  us.items.reverse();
  return { jp, us };
}

test("product names follow the pricing region until selected independently of the interface", () => {
  const catalogs = fixtures();
  const index = indexQuotes(catalogs, { "global:42": "破曉外套" });
  const englishUi = localizeCatalog(catalogs, index, "jp", "en");
  assert.equal(englishUi.categories[0].name, "Rides");
  assert.equal(englishUi.items[0].name, "暁の剣士の服");
  assert.equal(englishUi.items[0].nameLanguage, "ja-jp");
  const japaneseUi = localizeCatalog(catalogs, index, "us", "ja");
  assert.equal(japaneseUi.items[2].name, "Daybreak Coat");
  assert.equal(japaneseUi.items[2].nameLanguage, "en-us");
  const translated = localizeCatalog(catalogs, index, "us", "ja", "zh-TW");
  assert.equal(translated.items[2].name, "破曉外套");
  assert.equal(translated.items[2].nameLanguage, "zh-TW");
  assert.deepEqual(translated.categories, japaneseUi.categories);
  assert.equal(translated.items[2].detailUrl, catalogs.us.items[2].detailUrl);
});

test("language switches replace labels by ID without changing prices, filters or links", () => {
  const catalogs = fixtures();
  const { jp, us } = catalogs;
  const index = indexQuotes(catalogs);
  assert.equal(localizeCatalog(catalogs, index, "jp", "ja"), jp);
  assert.equal(localizeCatalog(catalogs, index, "us", "en"), us);
  const english = localizeCatalog(catalogs, index, "jp", "en", "en");
  assert.equal(english.market, jp.market);
  assert.equal(english.items[0].name, "Daybreak Coat");
  assert.equal(english.items[0].nameLanguage, "en-us");
  assert.equal(english.items[1].subCategoryName, "Solo");
  assert.equal(english.categories[0].name, "Rides");
  assert.equal(english.categories[0].subCategories[0].name, "Solo");
  assert.deepEqual(english.items.map((p) => p.id), jp.items.map((p) => p.id));
  assert.equal(english.items[0].price, 1200);
  assert.equal(english.items[0].regularPrice, 1600);
  assert.equal(english.items[0].priceHistory, jp.items[0].priceHistory);
  assert.equal(english.items[0].detailUrl, jp.items[0].detailUrl);
  const japanese = localizeCatalog(catalogs, index, "us", "ja", "ja");
  assert.equal(japanese.items[2].name, "暁の剣士の服");
  assert.equal(japanese.items[2].price, 900);
  assert.equal(japanese.items[2].detailUrl, us.items[2].detailUrl);
  assert.equal(jp.items[0].name, "暁の剣士の服");
});

test("Traditional Chinese names are aliases of Global IDs in either region", () => {
  const catalogs = fixtures();
  const names = { "global:42": "破曉外套（單件）", "global:999": "已下架" };
  const index = indexQuotes(catalogs, names);
  assert.equal(index.has("global:999"), false);
  const pair = index.get("global:42")!;
  for (const input of ["　破曉外套(單件) ", "暁の剣士", "ＤＡＹbreak"]) {
    assert.ok(matchesName(pair, normalizeSearch(input)));
  }
  assert.ok(!matchesName(index.get("global:85")!, "破曉"));

  for (const region of ["jp", "us"] as const) {
    const original = catalogs[region];
    const translated = localizeCatalog(catalogs, index, region, "zh-TW", "zh-TW");
    assert.deepEqual(translated.items.map((item) => item.id), original.items.map((item) => item.id));
    const coat = translated.items.find((item) => item.id === "global:42")!;
    const listing = original.items.find((item) => item.id === coat.id)!;
    assert.deepEqual(coat, {
      ...listing, name: names["global:42"], nameLanguage: "zh-TW",
      mainCategoryName: "服裝套組", categoryLanguage: "zh-TW",
    });
    assert.equal(pair[region]?.name, region === "jp" ? "暁の剣士の服" : "Daybreak Coat");
    const fallback = translated.items.find((item) => item.id === "global:85")!;
    assert.equal(fallback.name, region === "jp" ? "星の靴" : "Starlight Boots");
    assert.equal(fallback.nameLanguage, original.market.lang);
    assert.equal(fallback.categoryLanguage, "zh-TW");
  }
});

test("an alias for a one-region item cannot introduce another quote or translate an unknown category", () => {
  const catalogs = fixtures();
  catalogs.us.items.pop();
  const jp = catalogs.jp;
  jp.categories[1].id = "999";
  jp.items[0].mainCategoryId = "999";
  const index = indexQuotes(catalogs, { "global:42": "破曉外套" });
  const item = localizeCatalog(catalogs, index, "jp", "zh-TW", "zh-TW").items[0];
  assert.equal(item.name, "破曉外套");
  assert.equal(item.mainCategoryName, "衣装");
  assert.equal(item.categoryLanguage, "ja-jp");
  assert.ok(!localizeCatalog(catalogs, index, "us", "zh-TW", "zh-TW").items.some((other) => other.id === item.id));
  assert.deepEqual(wishlistPrices(index, new Set([item.id])), {
    requested: 1, jp: { amount: 1200, count: 1 }, us: { amount: 0, count: 0 },
  });
});

test("both native names remain searchable with width and case differences", () => {
  const index = indexQuotes(fixtures());
  const pair = index.get("global:42")!;
  assert.ok(matchesName(pair, normalizeSearch("　ＤＡＹｂｒｅＡＫ coat ")));
  assert.ok(matchesName(pair, normalizeSearch("剣士")));
  assert.ok(!matchesName(pair, normalizeSearch("Starlight")));
  assert.equal(normalizeSearch("ﾏｳﾝﾄ"), "マウント");
});

test("price comparisons reject inconsistent snapshots and identities", () => {
  const catalogs = fixtures();
  catalogs.us.items[0].skuId = "CONFLICT";
  assert.throws(() => indexQuotes(catalogs), /SKU/);
  assert.throws(() => indexQuotes({ ...catalogs, us: catalogs.jp }), /snapshots/);
  catalogs.us.crawledAt = "2026-01-01T00:00:00Z";
  assert.throws(() => indexQuotes(catalogs), /snapshots/);
});

test("missing regional listings fall back to native names and never count as free", () => {
  const catalogs = fixtures();
  catalogs.us.items.pop(); // Coat is JP only
  catalogs.jp.items.splice(1, 1); // Ride is US only
  const index = indexQuotes(catalogs);
  const english = localizeCatalog(catalogs, index, "jp", "en", "en");
  assert.equal(english.items[0].name, "暁の剣士の服");
  assert.equal(english.items[0].nameLanguage, "ja-jp");
  assert.equal(index.get("global:42")?.us, undefined);
  assert.equal(index.get("global:73")?.jp, undefined);
  assert.equal(index.get("global:85")?.us?.price, 0);
  assert.deepEqual(wishlistPrices(index, new Set(["tc1", "global:42", "global:73", "global:85", "global:901"])), {
    requested: 4, jp: { amount: 1200, count: 2 }, us: { amount: 1999, count: 2 },
  });
});

test("wishlist prices sum sale, regular and free listings in their own minor units", () => {
  const index = indexQuotes(fixtures());
  assert.deepEqual(wishlistPrices(index, new Set(index.keys())), {
    requested: 3, jp: { amount: 3700, count: 3 }, us: { amount: 2899, count: 3 },
  });
});

test("optional USD conversion uses explicit rates and rounds only once per total", () => {
  for (const input of ["", "0", "-1", "abc", "NaN", "1e2", "1,500", "10000", "150.00001"]) {
    assert.equal(parseRate(input), null);
  }
  assert.equal(parseRate(" １５０．５０ "), 1505000);
  assert.equal(parseRate("0.0001"), 1);
  const rate = parseRate("150")!;
  assert.equal(approximateYen(700, rate), 1050);
  assert.equal(approximateYen(0, rate), 0);
  assert.equal(approximateYen(1, rate), 2);
  assert.equal(approximateYen(2, rate), 3);
  assert.equal(approximateYen(1999, parseRate("145.1234")!), 2901);
});
