import type { GlobalItem } from "@/types";
import { traditionalCategories } from "./globalCategories";
import type { GlobalCatalog } from "./items";
import type { Language } from "./storeText";

export type Region = "jp" | "us";
export const regionalLanguage = { jp: "ja", us: "en" } as const;
export type GlobalCatalogs = Record<Region, GlobalCatalog>;
export type Quotes = Partial<Record<Region, GlobalItem>> & { zhTW?: string };
export type QuoteIndex = ReadonlyMap<string, Quotes>;

export function normalizeSearch(text: string) {
  return text.normalize("NFKC").toLowerCase().trim();
}

// The catalog importer verifies identity across markets. Never infer a pair
// from a translated name, thumbnail, listing position or in-game item.
export function indexQuotes({ jp, us }: GlobalCatalogs, traditionalNames: Readonly<Record<string, string>> = {}): QuoteIndex {
  if (jp.market.currency !== "JPY" || us.market.currency !== "USD" || jp.crawledAt !== us.crawledAt) {
    throw new Error("Expected matching JP and US snapshots");
  }
  const index = new Map<string, Quotes>();
  for (const item of jp.items) index.set(item.id, { jp: item });
  for (const item of us.items) {
    const match = index.get(item.id);
    if (match?.jp && match.jp.skuId !== item.skuId) throw new Error(`Conflicting SKU for ${item.id}`);
    index.set(item.id, { ...match, us: item });
  }
  // A translation can label a listing, but can never create one.
  for (const [id, name] of Object.entries(traditionalNames)) {
    const pair = index.get(id);
    if (pair && name) pair.zhTW = name;
  }
  return index;
}

export function matchesName(quotes: Quotes, query: string) {
  return [quotes.zhTW, quotes.jp?.name, quotes.us?.name].some((name) => name && normalizeSearch(name).includes(query));
}

// Categories are interface labels. Product names have a separate preference.
// Availability, order, prices and links always come from the selected market.
export function localizeCatalog(
  catalogs: GlobalCatalogs, index: QuoteIndex, region: Region, language: Language,
  productLanguage: Language = regionalLanguage[region],
): GlobalCatalog {
  const catalog = catalogs[region];
  const source = language === "en" ? "us" : language === "ja" ? "jp" : null;
  const names = productLanguage === "en" ? "us" : productLanguage === "ja" ? "jp" : null;
  if (source === region && names === region) return catalog;
  const labels = source ? catalogs[source].categories : traditionalCategories;
  const languageTag = source ? catalogs[source].market.lang : "zh-TW";
  const categories = catalog.categories.map((main) => {
    const other = labels.find((c) => c.id === main.id);
    if (!other) return main;
    return {
      ...main, name: other.name, language: languageTag,
      subCategories: main.subCategories.map((sub) => {
        const localized = other.subCategories.find((s) => s.id === sub.id);
        return localized ? { ...sub, name: localized.name, language: languageTag } : sub;
      }),
    };
  });
  const items = catalog.items.map((item) => {
    const pair = index.get(item.id);
    const name = names ? pair?.[names]?.name : pair?.zhTW;
    const main = categories.find((c) => c.id === item.mainCategoryId);
    const sub = main?.subCategories.find((s) => s.id === item.subCategoryId);
    return {
      ...item,
      name: name ?? item.name,
      nameLanguage: name ? (names ? catalogs[names].market.lang : "zh-TW") : catalog.market.lang,
      mainCategoryName: main?.name ?? item.mainCategoryName,
      subCategoryName: sub?.name ?? item.subCategoryName,
      categoryLanguage: (sub ?? main)?.language ?? catalog.market.lang,
    };
  });
  return { ...catalog, categories, items };
}

export function wishlistPrices(index: QuoteIndex, wishlist: ReadonlySet<string>) {
  const totals = { jp: { amount: 0, count: 0 }, us: { amount: 0, count: 0 } };
  let requested = 0;
  for (const id of wishlist) {
    if (!id.startsWith("global:")) continue;
    requested++;
    const pair = index.get(id);
    for (const region of ["jp", "us"] as const) {
      const quote = pair?.[region];
      if (quote) {
        totals[region].amount += quote.price;
        totals[region].count++;
      }
    }
  }
  return { ...totals, requested };
}

// JPY per USD in ten-thousandths. Keep cents and the rate integral until
// rounding once to the nearest yen, including when converting a whole basket.
export function parseRate(input: string): number | null {
  const match = /^(\d{1,4})(?:\.(\d{1,4}))?$/.exec(input.normalize("NFKC").trim());
  if (!match) return null;
  const rate = Number(match[1]) * 10_000 + Number((match[2] ?? "").padEnd(4, "0"));
  return rate > 0 ? rate : null;
}

export function approximateYen(cents: number, rate: number): number {
  return Math.round(cents * rate / 1_000_000);
}
