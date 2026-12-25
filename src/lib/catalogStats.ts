import type { CatalogItem, StoreItem } from "@/types";
import { getComparisonPercent, isOnSale } from "./priceUtils";

export interface CategoryCounts {
  total: number;
  byMain: Record<string, number>;
  bySub: Record<string, number>;
}

export interface SaleSummary {
  count: number;
  figure: string;
}

// Sub-category ids repeat across main categories, so `bySub` is keyed by both.
export function subCountKey(mainId: string, subId: string): string {
  return `${mainId}/${subId}`;
}

export function getCategoryCounts(items: StoreItem[]): CategoryCounts {
  const byMain: Record<string, number> = {};
  const bySub: Record<string, number> = {};
  for (const item of items) {
    byMain[item.mainCategoryId] = (byMain[item.mainCategoryId] ?? 0) + 1;
    if (item.subCategoryId) {
      const key = subCountKey(item.mainCategoryId, item.subCategoryId);
      bySub[key] = (bySub[key] ?? 0) + 1;
    }
  }
  return { total: items.length, byMain, bySub };
}

export function getSaleSummary(items: CatalogItem[], upTo = (discount: string) => `最高 ${discount}`): SaleSummary | null {
  const percents = items
    .filter(isOnSale)
    .map((item) => Math.abs(getComparisonPercent(item) ?? 0));
  if (percents.length === 0) return null;
  const largest = Math.max(...percents);
  const figure = largest === Math.min(...percents) ? `−${largest}%` : upTo(`−${largest}%`);
  return { count: percents.length, figure };
}
