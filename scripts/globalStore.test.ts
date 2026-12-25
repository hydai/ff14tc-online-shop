import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import saved from "../data/global.json";
import { globalFixture } from "./fixtures/globalCatalog";
import { MARKETS, readMarket, refreshCatalogs, type ReadPage } from "./globalStore";

// Serve the same shape as the store, paginated even for a three-item fixture.
function fakeStore() {
  const paths: string[] = [];
  const read: ReadPage = async (path) => {
    paths.push(path);
    const { pathname, searchParams: query } = new URL(path, "https://test.invalid/");
    const input = globalFixture(query.get("lang") === "ja-jp" ? "JPY" : "USD");
    if (pathname === "/categories") return { status: 0, categories: input.categories };
    assert.equal(pathname, "/products/");
    assert.equal(query.get("currency"), input.market.currency);
    assert.equal(query.get("limit"), "200");
    const products = input.products.filter((p) =>
      (!query.has("categoryId") || String(p.categoryId) === query.get("categoryId")) &&
      (!query.has("subCategoryId") || String(p.subCategoryId) === query.get("subCategoryId"))
    );
    const offset = Number(query.get("offset"));
    const page = products.slice(offset, offset + 1).map((p) => ({
      id: p.id, skuId: p.skuId, name: p.name, currency: p.currency,
      price: p.price, salePrice: p.salePrice, distributionType: p.distributionType,
      thumbnailUrl: `https://onlinestore-img.finalfantasyxiv.com/demo/${p.id}.jpg`,
      extraField: "ignored",
    }));
    return { status: 0, products: page, meta: { count: page.length, nextOffset: offset + 1 < products.length ? offset + 1 : null } };
  };
  return { paths, read };
}

const at = "2026-12-25T00:00:00Z";

test("the checked-in catalogs have matching identities, localized links and current price histories", () => {
  assert.equal(saved.jp.crawledAt, saved.us.crawledAt);
  assert.ok(Number.isFinite(Date.parse(saved.jp.crawledAt)));
  const skus = new Map<string, string>();
  const ids = new Map<string, string>();
  for (const key of ["jp", "us"] as const) {
    const { market, categories, items } = saved[key];
    const { lang, currency } = MARKETS[key];
    assert.deepEqual(market, MARKETS[key]);
    assert.ok(items.length > 0);
    assert.equal(new Set(items.map((item) => item.id)).size, items.length);
    for (const item of items) {
      assert.match(item.id, /^global:[1-9]\d*$/);
      assert.ok(item.name.trim() && item.skuId.trim());
      assert.equal(skus.get(item.id) ?? item.skuId, item.skuId);
      assert.equal(ids.get(item.skuId) ?? item.id, item.id);
      skus.set(item.id, item.skuId);
      ids.set(item.skuId, item.id);
      const category = categories.find((c) => c.id === item.mainCategoryId);
      assert.ok(category && category.name === item.mainCategoryName);
      if (category.subCategories.length) {
        assert.ok(category.subCategories.some((s) => s.id === item.subCategoryId && s.name === item.subCategoryName));
      }
      const id = item.id.slice("global:".length);
      assert.equal(item.detailUrl, `https://store.finalfantasyxiv.com/ffxivstore/${lang}/product/${id}?lang=${lang}&currency=${currency}`);
      assert.equal(new URL(item.imageUrl).origin, "https://onlinestore-img.finalfantasyxiv.com");
      assert.equal(item.priceHistory[0].price, item.price);
      assert.equal(item.promotion, item.price < item.regularPrice);
    }
  }
});

test("reads all pages in store order and joins leaf categories by ID in each market", async () => {
  for (const market of Object.values(MARKETS)) {
    const { read, paths } = fakeStore();
    const catalog = await readMarket(market, read, at);
    assert.deepEqual(catalog.items.map((p) => [p.id, p.mainCategoryId, p.subCategoryId]), [
      ["global:42", "1", ""], ["global:73", "9", "1"], ["global:85", "1", ""],
    ]);
    assert.equal(paths.length, 7);
    assert.equal(paths[0], `categories?lang=${market.lang}`);
    assert.ok(paths.some((p) => p.includes("categoryId=1&offset=1")));
    assert.ok(paths.some((p) => p.includes("categoryId=9&subCategoryId=1")));
    assert.equal(catalog.items[0].price, market.currency === "JPY" ? 1200 : 900);
    assert.equal(catalog.items[2].price, 0);
    assert.ok(!("extraField" in catalog.items[2]));
  }
});

test("does not accept failed, incomplete, looping or duplicate pages", async () => {
  const { read } = fakeStore();
  const row = (await read("products/?lang=en-us&currency=USD&limit=200&offset=0") as { products: object[] }).products[0];
  for (const [payload, expected] of [
    [{ status: 1, products: [] }, /response/],
    [{ status: 0, products: [], meta: { count: 0, nextOffset: null } }, /Empty/],
    [{ status: 0, products: [row], meta: { count: 2, nextOffset: null } }, /pagination/],
    [{ status: 0, products: [row], meta: { count: 1, nextOffset: 0 } }, /pagination/],
    [{ status: 0, products: [row], meta: { count: 1, nextOffset: 2 } }, /pagination/],
    [{ status: 0, products: [row, row], meta: { count: 2, nextOffset: null } }, /Duplicate product/],
  ] as const) {
    await assert.rejects(readMarket(MARKETS.us, async (path) =>
      path.startsWith("categories") ? read(path) : payload, at), expected);
  }
});

test("rejects an invalid quote, missing leaf, double membership or inconsistent price", async () => {
  const { read } = fakeStore();
  for (const [patch, expected] of [
    [{ currency: "JPY" }, /Invalid USD/],
    [{ thumbnailUrl: "https://example.org/photo.jpg" }, /Invalid USD/],
    [{ distributionType: 0 }, /Invalid USD/],
    [{ price: 333 }, /Inconsistent/],
  ] as const) {
    await assert.rejects(readMarket(MARKETS.us, async (path) => {
      const response = await read(path) as { products: object[] };
      if (path.includes("categoryId=9")) Object.assign(response.products[0], patch);
      return response;
    }, at), expected);
  }
  const withoutRide: ReadPage = async (path) => path.includes("categoryId=9")
    ? { status: 0, products: [], meta: { count: 0, nextOffset: null } }
    : read(path);
  await assert.rejects(readMarket(MARKETS.us, withoutRide, at), /Missing category/);
  const doubleRide: ReadPage = (path) => read(path.replace("categoryId=9&subCategoryId=1", "categoryId=1"));
  await assert.rejects(readMarket(MARKETS.us, doubleRide, at), /Duplicate category/);
});

test("one monthly update across both regions, with no requests on early or concurrent runs", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "global-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, "catalogs.json");
  const { read, paths } = fakeStore();
  const first = refreshCatalogs(output, read, new Date("2026-01-31T14:00:00Z"));
  await assert.rejects(refreshCatalogs(output, read), /EEXIST/);
  await first;
  assert.equal(paths.length, 14);
  const original = readFileSync(output, "utf8");
  const skipped = await refreshCatalogs(output, read, new Date("2026-02-28T13:59:59Z"));
  assert.equal(skipped.skippedUntil, "2026-02-28T14:00:00.000Z");
  assert.equal(paths.length, 14);
  assert.equal(readFileSync(output, "utf8"), original);
  const { catalogs } = await refreshCatalogs(output, async (path) => {
    const page = await read(path) as { products?: { id: number; salePrice: number | null }[] };
    for (const p of page.products ?? []) {
      if (path.includes("USD") && p.id === 42) p.salePrice = null;
    }
    return page;
  }, new Date(skipped.skippedUntil));
  assert.ok(catalogs);
  assert.deepEqual(catalogs.us.items[0].priceHistory.map((entry) => entry.price), [1200, 900]);
  assert.deepEqual(catalogs.jp.items[0].priceHistory.map((entry) => entry.price), [1200]);
  assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), catalogs);
});

test("a failed US import or conflicting shared identity keeps both previous catalogs intact", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "global-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, "catalogs.json");
  const { read } = fakeStore();
  await refreshCatalogs(output, read, new Date(at));
  const before = readFileSync(output, "utf8");
  for (const patch of [null, { distributionType: 1 }, { skuId: "OTHER" }, { id: 999 }]) {
    await assert.rejects(refreshCatalogs(output, async (path) => {
      const page = await read(path) as { products?: { id: number }[] };
      if (path.includes("USD") && page.products?.[0].id === 42) {
        if (!patch) throw new Error("HTTP 503");
        Object.assign(page.products[0], patch);
      }
      return page;
    }, new Date("2027-01-25")), /HTTP 503|Conflicting/);
    assert.equal(readFileSync(output, "utf8"), before);
    assert.ok(!existsSync(output + ".tmp"));
  }
});

test("keeps a regional product when its ID and SKU are both unique to that market", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "global-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { read } = fakeStore();
  const { catalogs } = await refreshCatalogs(join(dir, "catalogs.json"), async (path) => {
    const page = await read(path) as { products?: { id: number; skuId: string }[] };
    if (path.includes("USD") && page.products?.[0].id === 42) {
      page.products[0].id = 142;
      page.products[0].skuId = "US-ONLY";
    }
    return page;
  });
  assert.equal(catalogs?.jp.items[0].id, "global:42");
  assert.equal(catalogs?.us.items[0].id, "global:142");
});
