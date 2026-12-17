import { parse } from "node-html-parser";
import type { StoreItem, PriceEntry } from "../src/types";

export const BASE_URL = "https://www.ffxiv.com.tw";

// originalPrice: the regular price a sale listing shows struck through. Used to verify re-listings; not stored.
export type ParsedItem = Omit<StoreItem, "mainCategoryId" | "mainCategoryName" | "subCategoryId" | "subCategoryName" | "priceHistory"> & {
  originalPrice?: number;
};
export type CrawledItem = Omit<StoreItem, "priceHistory"> & { originalPrice?: number };

export interface OldStoreItem {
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
  priceHistory?: PriceEntry[];
}

export function parseItemsFromHtml(html: string): ParsedItem[] {
  const root = parse(html);
  const items: ParsedItem[] = [];

  for (const itemDiv of root.querySelectorAll(".item")) {
    const anchor = itemDiv.querySelector("a");
    if (!anchor) continue;

    const href = anchor.getAttribute("href") || "";
    const idMatch = href.match(/id=([^&]+)/);
    if (!idMatch) continue;

    const id = idMatch[1];
    const img = itemDiv.querySelector("img");
    const imageUrl = img?.getAttribute("src") || "";
    const name = itemDiv.querySelector(".name h3")?.text?.trim() || "";
    const priceText = itemDiv.querySelector(".price span")?.text?.trim() || "0";
    const price = parseInt(priceText.replace(/,/g, ""), 10) || 0;
    const promotionText = itemDiv.querySelector(".promotion .red")?.text?.trim() || "";
    const promotion = promotionText.length > 0;

    const detailUrl = href.startsWith("http")
      ? href
      : `${BASE_URL}/web/store/${href}`;

    const item: ParsedItem = { id, name, price, imageUrl, detailUrl, promotion };
    const originalPriceText = itemDiv.querySelector(".price .original_price")?.text?.trim();
    if (originalPriceText) item.originalPrice = parseInt(originalPriceText.replace(/,/g, ""), 10);
    items.push(item);
  }

  return items;
}

// The product code is the part of an ID before "_", e.g. "F0058" in "F0058_260112172739".
function productCode(id: string): string {
  return id.split("_")[0];
}

/**
 * During a sale (e.g. 七折) the store takes an item down and lists it again under a new ID that keeps
 * the product code and the image, and shows the item's regular price as the original price. Map each
 * such listing to the existing item it replaces, so the item keeps its ID (purchase tracking) and its
 * name, and the sale price lands in its price history. Ambiguous or inconsistent matches are left
 * unmerged and reported instead.
 */
function findRelistings(
  crawled: CrawledItem[],
  existingItems: Map<string, OldStoreItem>,
  warnings: string[]
): Map<string, OldStoreItem> {
  const crawledIds = new Set(crawled.map((item) => item.id));
  const missing = [...existingItems.values()].filter((item) => !crawledIds.has(item.id));
  const claims = new Map<string, { target: OldStoreItem; listings: CrawledItem[] }>();

  for (const listing of crawled) {
    if (existingItems.has(listing.id)) continue;
    const matches = missing.filter(
      (item) => productCode(item.id) === productCode(listing.id) && item.imageUrl === listing.imageUrl
    );
    if (matches.length === 0) continue;
    if (matches.length > 1) {
      warnings.push(`${listing.name} (${listing.id}) matches ${matches.map((m) => m.id).join(", ")}; kept as a new item`);
      continue;
    }

    const target = matches[0];
    const knownPrices = [...new Set([target.price, ...(target.priceHistory ?? []).map((entry) => entry.price)])];
    if (listing.originalPrice !== undefined && !knownPrices.includes(listing.originalPrice)) {
      warnings.push(
        `${listing.name} (${listing.id}) shows original price ${listing.originalPrice}, ` +
          `but ${target.id} has been ${knownPrices.join("/")}; kept as a new item`
      );
      continue;
    }

    const claim = claims.get(target.id) ?? { target, listings: [] };
    claim.listings.push(listing);
    claims.set(target.id, claim);
  }

  const relistings = new Map<string, OldStoreItem>();
  for (const { target, listings } of claims.values()) {
    if (listings.length > 1) {
      warnings.push(`${target.name} (${target.id}) matches ${listings.map((l) => l.id).join(", ")}; kept as new items`);
      continue;
    }
    relistings.set(listings[0].id, target);
  }
  return relistings;
}

export interface MergeResult {
  items: StoreItem[];
  /** Existing items no longer on the store, kept as they were. */
  preserved: OldStoreItem[];
  /** New listings merged into the existing item they replace. */
  relisted: { listingId: string; itemId: string; name: string }[];
  warnings: string[];
}

export function mergeCrawl(
  crawled: CrawledItem[],
  existingItems: Map<string, OldStoreItem>,
  crawledAt: string
): MergeResult {
  const warnings: string[] = [];
  const relistings = findRelistings(crawled, existingItems, warnings);
  const relisted: MergeResult["relisted"] = [];
  const mergedItems: StoreItem[] = [];

  for (const item of crawled) {
    const replaced = relistings.get(item.id);
    const existing = replaced ?? existingItems.get(item.id);
    let priceHistory: PriceEntry[];

    if (existing && existing.priceHistory && existing.priceHistory.length > 0) {
      // Item exists with history
      if (existing.priceHistory[0].price !== item.price) {
        // Price changed — prepend new entry
        priceHistory = [{ price: item.price, date: crawledAt }, ...existing.priceHistory];
      } else {
        // Price unchanged — keep existing history
        priceHistory = existing.priceHistory;
      }
    } else {
      // New item or migration from old format
      priceHistory = [{ price: item.price, date: crawledAt }];
    }

    // Preserve original name — never silently overwrite an existing mapping
    const name = existing?.name ? existing.name : item.name;
    const id = replaced ? replaced.id : item.id;
    if (replaced) relisted.push({ listingId: item.id, itemId: id, name });
    mergedItems.push({
      id,
      name,
      price: item.price,
      imageUrl: item.imageUrl,
      detailUrl: item.detailUrl,
      promotion: item.promotion,
      mainCategoryId: item.mainCategoryId,
      mainCategoryName: item.mainCategoryName,
      subCategoryId: item.subCategoryId,
      subCategoryName: item.subCategoryName,
      priceHistory,
    });
  }

  // Re-add items that were removed from the store
  const mergedIds = new Set(mergedItems.map((i) => i.id));
  const preserved: OldStoreItem[] = [];
  for (const [id, existing] of existingItems) {
    if (!mergedIds.has(id)) {
      preserved.push(existing);
      mergedItems.push({
        id: existing.id,
        name: existing.name,
        price: existing.price,
        imageUrl: existing.imageUrl,
        detailUrl: existing.detailUrl,
        mainCategoryId: existing.mainCategoryId,
        mainCategoryName: existing.mainCategoryName,
        subCategoryId: existing.subCategoryId,
        subCategoryName: existing.subCategoryName,
        promotion: existing.promotion,
        priceHistory: existing.priceHistory ?? [{ price: existing.price, date: crawledAt }],
      });
    }
  }

  return { items: mergedItems, preserved, relisted, warnings };
}
