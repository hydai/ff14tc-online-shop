import type { StoreItem } from "@/types";

const NEWEST_ENTRY = Date.UTC(2026, 11, 18); // 2026-12-18: Date.UTC counts months from 0
const DAY_MS = 24 * 60 * 60 * 1000;

// Test-only factory shared by the src/lib tests. `prices[0]` is the current
// price and `prices[1]` the previous one, matching `getPreviousPrice`. Each
// entry is dated one day before the one in front of it, however long the history.
export function makeItem(over: Partial<StoreItem> & { prices?: number[] } = {}): StoreItem {
  const { prices = [100], ...rest } = over;
  return {
    id: "X", name: "測試", price: prices[0], imageUrl: "", detailUrl: "",
    mainCategoryId: "1", mainCategoryName: "外觀與造型", subCategoryId: "1", subCategoryName: "幻想藥水",
    promotion: false,
    priceHistory: prices.map((price, i) => ({ price, date: new Date(NEWEST_ENTRY - i * DAY_MS).toISOString() })),
    ...rest,
  };
}
