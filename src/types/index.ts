export interface PriceEntry {
  price: number;
  date: string; // ISO 8601 timestamp
}

export interface StoreItem {
  id: string;
  name: string;
  price: number;
  imageUrl: string;
  detailUrl: string;
  mainCategoryId: string;
  mainCategoryName: string;
  subCategoryId: string;
  subCategoryName: string;
  promotion: boolean;
  priceHistory: PriceEntry[];
}

export interface CrawlResult {
  crawledAt: string;
  totalItems: number;
  items: StoreItem[];
}

// Keep the existing TC JSON and profile IDs unchanged. Global prices use
// integer minor units, and the same product ID across all markets.
export type GlobalMarket = { store: "global" } & (
  | { lang: "ja-jp"; currency: "JPY" }
  | { lang: "en-us"; currency: "USD" }
  | { lang: "en-gb"; currency: "GBP" | "EUR" }
  | { lang: "fr-fr" | "de-de"; currency: "EUR" }
);

export type Market = { store: "tc"; lang: "zh-TW"; currency: "crystal" } | GlobalMarket;
export type Store = Market["store"];

export interface GlobalItem extends StoreItem {
  id: `global:${number}`;
  nameLanguage?: string;
  categoryLanguage?: string;
  skuId: string;
  regularPrice: number;
  delivery: "account" | "character";
}

export type CatalogItem = StoreItem | GlobalItem;

export interface Profile {
  id: string;            // 8-char alphanumeric ID within a store
  store?: Store;         // Untagged profiles belong to TC
  name: string;          // Character name
  purchased: string[];   // Item IDs
  wishlist: string[];    // Item IDs
  updatedAt: number;     // Unix ms timestamp
}

export interface ProfileStore {
  version: 1;
  activeProfileId: string | null;
  profiles: Profile[];
  localOnlyId?: string;  // The migrated Global list stays private until opted in
}
