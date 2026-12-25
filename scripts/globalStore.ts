import { closeSync, existsSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { createGlobalCatalog, type GlobalSnapshot } from "../src/lib/globalCatalog";
import type { GlobalCatalog } from "../src/lib/items";
import type { GlobalMarket } from "../src/types";

export const MARKETS = {
  jp: { store: "global", lang: "ja-jp", currency: "JPY" },
  us: { store: "global", lang: "en-us", currency: "USD" },
} as const satisfies Record<string, GlobalMarket>;

type Market = (typeof MARKETS)[keyof typeof MARKETS];
type Product = GlobalSnapshot["products"][number];
type Listing = Omit<Product, "categoryId" | "subCategoryId">;
type Category = GlobalSnapshot["categories"][number];
type Membership = Pick<Product, "categoryId" | "subCategoryId">;
export type ReadPage = (path: string) => Promise<unknown>;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected a catalog object");
  return value as Record<string, unknown>;
}

function rows(value: unknown, field: "categories" | "products"): unknown[] {
  const response = record(value);
  if (response.status !== 0 || !Array.isArray(response[field])) {
    throw new Error(`Invalid ${field} response (status ${response.status})`);
  }
  return response[field];
}

function named(value: unknown) {
  const { id, name } = record(value);
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1 || typeof name !== "string" || !name.trim()) {
    throw new Error("Missing or invalid catalog ID or name");
  }
  return { id, name };
}

function categoriesOf(response: unknown): Category[] {
  const mainIds = new Set<number>();
  const categories = rows(response, "categories").map((entry) => {
    const main = named(entry);
    const { subCategories } = record(entry);
    if (mainIds.has(main.id) || !Array.isArray(subCategories)) throw new Error(`Invalid category ${main.id}`);
    mainIds.add(main.id);
    const subs = subCategories.map(named);
    if (new Set(subs.map((s) => s.id)).size !== subs.length) throw new Error(`Duplicate subcategory in ${main.id}`);
    return { ...main, subCategories: subs };
  });
  if (!categories.length) throw new Error("Empty category tree");
  return categories;
}

function listingOf(value: unknown, market: Market): Listing {
  const { id, name } = named(value);
  const { skuId, thumbnailUrl, distributionType, currency, price, salePrice } = record(value);
  if (
    typeof skuId !== "string" || !skuId.trim() ||
    typeof thumbnailUrl !== "string" || !thumbnailUrl.startsWith("https://onlinestore-img.finalfantasyxiv.com/") ||
    (distributionType !== 1 && distributionType !== 2) || currency !== market.currency ||
    typeof price !== "number" || (salePrice !== null && typeof salePrice !== "number")
  ) {
    throw new Error(`Invalid ${market.currency} listing ${id}`);
  }
  return { id, name, skuId, thumbnailUrl, distributionType, currency: market.currency, price, salePrice };
}

// The API's count is per page, including the last, potentially short page.
async function* listings(market: Market, read: ReadPage, membership?: Membership) {
  const query = new URLSearchParams({ lang: market.lang, currency: market.currency, limit: "200" });
  if (membership) {
    query.set("categoryId", String(membership.categoryId));
    if (membership.subCategoryId !== null) query.set("subCategoryId", String(membership.subCategoryId));
  }
  let offset = 0;
  while (true) {
    query.set("offset", String(offset));
    const page = await read(`products/?${query}`);
    const products = rows(page, "products");
    const { count, nextOffset } = record(record(page).meta);
    if (count !== products.length || products.length > 200 ||
        (nextOffset !== null && (products.length === 0 || nextOffset !== offset + products.length))) {
      throw new Error(`Invalid pagination at ${query}`);
    }
    for (const product of products) yield listingOf(product, market);
    if (nextOffset === null) break;
    offset += products.length;
  }
}

export async function readMarket(
  market: Market,
  read: ReadPage,
  crawledAt: string,
  previous?: GlobalCatalog,
): Promise<GlobalCatalog> {
  const categories = categoriesOf(await read(`categories?lang=${market.lang}`));
  const all = new Map<number, Listing>();
  for await (const row of listings(market, read)) {
    if (all.has(row.id)) throw new Error(`Duplicate product ${row.id}`);
    all.set(row.id, row);
  }
  if (!all.size) throw new Error(`Empty ${market.currency} catalog`);

  // The all-items list defines order. Leaf lists supply category membership.
  const members = new Map<number, Membership>();
  for (const main of categories) {
    const leaves = main.subCategories.length ? main.subCategories.map((sub) => sub.id) : [null];
    for (const subCategoryId of leaves) {
      const membership = { categoryId: main.id, subCategoryId };
      for await (const row of listings(market, read, membership)) {
        const product = all.get(row.id);
        if (!product || product.skuId !== row.skuId || product.price !== row.price ||
            product.salePrice !== row.salePrice || product.distributionType !== row.distributionType) {
          throw new Error(`Inconsistent ${market.currency} category listing for ${row.id}`);
        }
        if (members.has(row.id)) throw new Error(`Duplicate category membership for ${row.id}`);
        members.set(row.id, membership);
      }
    }
  }

  const products = Array.from(all.values(), (row) => {
    const category = members.get(row.id);
    if (!category) throw new Error(`Missing category for ${market.currency} product ${row.id}`);
    return { ...row, ...category };
  });
  return createGlobalCatalog({ market, crawledAt, categories, products }, previous);
}

type Catalogs = Record<keyof typeof MARKETS, GlobalCatalog>;

// A product can be missing in one market. An ID or SKU cannot identify
// different products in two markets sharing a purchase list.
function checkIdentity({ jp, us }: Catalogs) {
  const byId = new Map(jp.items.map((item) => [item.id, item]));
  const bySku = new Map(jp.items.map((item) => [item.skuId, item.id]));
  for (const item of us.items) {
    const other = byId.get(item.id);
    const id = bySku.get(item.skuId);
    if ((other && (other.skuId !== item.skuId || other.delivery !== item.delivery)) || (id && id !== item.id)) {
      throw new Error(`Conflicting JP/US identity for ${item.id}`);
    }
  }
}

// Allow one refresh per month. Clamp e.g. January 31 to February 28/29.
function nextRefresh(at: string): number {
  const next = new Date(at);
  if (!Number.isFinite(next.getTime())) throw new Error("Invalid previous crawl date");
  const day = next.getUTCDate();
  next.setUTCMonth(next.getUTCMonth() + 2, 0);
  next.setUTCDate(Math.min(day, next.getUTCDate()));
  return next.getTime();
}

export async function refreshCatalogs(path: string, read: ReadPage, now = new Date()) {
  // Hold the temporary output exclusively so two local runs cannot both start a crawl.
  const temp = `${path}.tmp`;
  const file = openSync(temp, "wx");
  let replaced = false;
  try {
    const previous: Catalogs | undefined = existsSync(path)
      ? JSON.parse(readFileSync(path, "utf8"))
      : undefined;
    if (previous !== undefined) {
      if (previous.jp.crawledAt !== previous.us.crawledAt ||
          previous.jp.market.currency !== "JPY" || previous.us.market.currency !== "USD") {
        throw new Error("Inconsistent prior JP/US catalogs");
      }
      const due = nextRefresh(previous.jp.crawledAt);
      if (now.getTime() < due) return { skippedUntil: new Date(due).toISOString() };
    }

    const at = now.toISOString();
    const jp = await readMarket(MARKETS.jp, read, at, previous?.jp);
    const us = await readMarket(MARKETS.us, read, at, previous?.us);
    const catalogs = { jp, us };
    checkIdentity(catalogs);
    writeFileSync(file, JSON.stringify(catalogs, null, 2) + "\n");
    renameSync(temp, path);
    replaced = true;
    return { catalogs };
  } finally {
    closeSync(file);
    if (!replaced) unlinkSync(temp);
  }
}
