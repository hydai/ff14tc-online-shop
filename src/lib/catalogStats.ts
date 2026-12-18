import type { StoreItem } from "@/types";
import { getPriceChangePercent, hasPriceDropped } from "./priceUtils";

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

export function getSaleSummary(items: StoreItem[]): SaleSummary | null {
  const percents = items
    .filter(hasPriceDropped)
    // A drop always has a previous price above 0, so the percent is never null.
    .map((item) => Math.abs(getPriceChangePercent(item) ?? 0));
  if (percents.length === 0) return null;
  const largest = Math.max(...percents);
  const figure = largest === Math.min(...percents) ? `−${largest}%` : `最高 −${largest}%`;
  return { count: percents.length, figure };
}
