import type { CrawlResult, GlobalItem, GlobalMarket, Market } from "@/types";

export interface Category {
  id: string;
  name: string;
  language?: string;
}

export interface MainCategory extends Category {
  subCategories: Category[];
}

export interface GlobalCatalog {
  market: GlobalMarket;
  crawledAt: string;
  items: GlobalItem[];
  categories: MainCategory[];
}

export type Catalog = GlobalCatalog | ReturnType<typeof createTcCatalog>;

export function createTcCatalog({ crawledAt, items }: CrawlResult) {
  // The TC export stores category names on each row. Preserve first-seen
  // order and scope repeated subcategory IDs to their parent.
  const categories = new Map<string, MainCategory>();
  for (const item of items) {
    const { mainCategoryId: id, subCategoryId: subId } = item;
    if (!id) continue;
    let main = categories.get(id);
    if (!main) {
      main = { id, name: item.mainCategoryName, subCategories: [] };
      categories.set(id, main);
    }
    if (subId && !main.subCategories.some((sub) => sub.id === subId)) {
      main.subCategories.push({ id: subId, name: item.subCategoryName });
    }
  }

  return {
    market: { store: "tc", lang: "zh-TW", currency: "crystal" } as const,
    crawledAt,
    items,
    categories: Array.from(categories.values()),
  };
}

// Count saved IDs even if a product has been delisted. Existing TC saves
// use bare IDs, so only the new store needs a prefix.
export function countTracked(market: Market, ids: ReadonlySet<string>): number {
  const global = market.store === "global";
  let count = 0;
  for (const id of ids) {
    if (typeof id === "string" && id.startsWith("global:") === global) count++;
  }
  return count;
}

export function wishlistTotal(catalog: Catalog, wishlist: ReadonlySet<string>): number {
  let total = 0;
  for (const item of catalog.items) {
    if (wishlist.has(item.id)) total += item.price;
  }
  return total;
}
