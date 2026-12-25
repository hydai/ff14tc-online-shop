import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parse } from "node-html-parser";
import tcData from "../../data/items.json";
import { globalFixture } from "../../scripts/fixtures/globalCatalog";
import Storefront from "../components/Storefront";
import { ComparisonSummary, RegionalPrices } from "../components/PriceComparison";
import { getSaleSummary } from "./catalogStats";
import { createGlobalCatalog } from "./globalCatalog";
import { indexQuotes, parseRate } from "./regionalPrices";
import { createTcCatalog, type Catalog } from "./items";
import { hasPriceDropped, isOnSale } from "./priceUtils";
import { makeItem } from "./testFixtures";

function render(catalog: Catalog) {
  return parse(renderToStaticMarkup(createElement(Storefront, {
    catalog,
    purchased: new Set(["42", "global:73"]),
    wishlist: new Set(["42", "global:42", "global:73"]),
    onTogglePurchased: () => {},
    onToggleWishlist: () => {},
    syncStatus: "offline",
  })));
}

test("the TC export retains all raw IDs, history, listing order and historical discounts", () => {
  const tc = createTcCatalog(structuredClone(tcData));
  assert.equal(tc.items.length, tcData.totalItems);
  assert.deepEqual(tc.items, tcData.items);
  assert.equal(tc.crawledAt, tcData.crawledAt);
  const drops = tcData.items.filter(hasPriceDropped);
  assert.deepEqual(tc.items.filter(isOnSale), drops);
  assert.equal(getSaleSummary(tc.items)?.count ?? 0, drops.length);
  const ordered = (values: string[]) => Array.from(new Set(values.filter(Boolean)));
  assert.deepEqual(tc.categories.map((c) => c.id), ordered(tcData.items.map((item) => item.mainCategoryId)));
  for (const main of tc.categories) {
    const matching = tcData.items.filter((item) => item.mainCategoryId === main.id);
    assert.deepEqual(main.subCategories.map((s) => s.id), ordered(matching.map((item) => item.subCategoryId)));
  }
});

test("TC cards keep the crystal unit, purchase state, live store link and price change", () => {
  const item = makeItem({ id: "42", prices: [945, 1350], imageUrl: "/file.svg", detailUrl: "https://example.org/listing" });
  const page = render(createTcCatalog({ crawledAt: "", items: [item], totalItems: 1 }));
  const header = page.querySelector("header")!.textContent;
  assert.match(header, /FFXIV TC/);
  assert.match(header, /願望 1 件945水晶/);
  assert.ok(page.querySelector('article [aria-label="取消已購買：測試"]'));
  assert.ok(page.querySelector('article [aria-label="移出願望清單：測試"]'));
  assert.ok(page.querySelector('article [title="原價 1,350 水晶, 現價 945 水晶"]'));
  assert.equal(page.querySelector("article a")?.getAttribute("href"), item.detailUrl);
  assert.equal(page.querySelector("article s")?.textContent, "1,350");
});

test("comparison cards and totals distinguish an absent listing from a listed free item", () => {
  const jp = createGlobalCatalog(globalFixture("JPY"));
  const us = createGlobalCatalog(globalFixture("USD"));
  us.items.pop();
  const quotes = indexQuotes({ jp, us });
  const card = parse(renderToStaticMarkup(createElement(RegionalPrices, {
    pair: quotes.get("global:85")!, currency: "JPY", rate: parseRate("150"),
  })));
  assert.match(card.textContent, /0JPY/);
  assert.match(card.textContent, /此區無報價/);
  assert.doesNotMatch(card.textContent, /0\.00USD|≈/);
  assert.equal(card.querySelectorAll("a").length, 1);
  assert.equal(card.querySelector("a")?.getAttribute("href"), jp.items[2].detailUrl);
  const summary = parse(renderToStaticMarkup(createElement(ComparisonSummary, {
    quotes, wishlist: new Set(["global:85"]), rateText: "150", onRateChange: () => {},
  })));
  assert.match(summary.textContent, /JPY0USD—/);
  assert.match(summary.textContent, /有 1 件無報價，未計入/);
});

test("the same saved IDs render as localized products with independent totals and delivery labels", () => {
  for (const currency of ["USD", "JPY"] as const) {
    const catalog = createGlobalCatalog(globalFixture(currency));
    const page = render(catalog);
    const jp = currency === "JPY";
    const header = page.querySelector("header")!.textContent;
    assert.match(header, /FFXIV GLOBAL/);
    assert.match(header, /已購買 · 33.3%/);
    assert.ok(header.includes(jp ? "願望 2 件3,700JPY" : "願望 2 件28.99USD"));
    assert.doesNotMatch(page.textContent, /水晶/);
    assert.match(page.textContent, /1 件特價商品/);
    assert.equal(page.querySelector("time")?.getAttribute("datetime"), catalog.crawledAt);
    const [coat, ride, free] = page.querySelectorAll("article");
    assert.equal(coat.querySelector("h3")?.getAttribute("lang"), catalog.market.lang);
    assert.ok(coat.textContent.includes(jp ? "衣装" : "Clothing"));
    assert.ok(ride.textContent.includes(jp ? "一人乗り" : "Solo"));
    assert.match(coat.textContent, /單一角色/);
    assert.match(ride.textContent, /服務帳號共用/);
    assert.ok(coat.querySelector('[aria-label^="移出願望清單"]'));
    assert.ok(coat.querySelector('[aria-label^="標記已購買"]'));
    assert.ok(ride.querySelector('[aria-label^="取消已購買"]'));
    assert.equal(coat.querySelector("s")?.textContent, jp ? "1,600" : "12.00");
    assert.ok(free.textContent.includes(jp ? "0JPY" : "0.00USD"));
  }
});
