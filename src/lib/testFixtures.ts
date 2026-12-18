import type { StoreItem } from "@/types";

// Test-only factory shared by the src/lib tests. `prices[0]` is the current
// price and `prices[1]` the previous one, matching `getPreviousPrice`.
export function makeItem(over: Partial<StoreItem> & { prices?: number[] } = {}): StoreItem {
  const { prices = [100], ...rest } = over;
  return {
    id: "X", name: "測試", price: prices[0], imageUrl: "", detailUrl: "",
    mainCategoryId: "1", mainCategoryName: "外觀與造型", subCategoryId: "1", subCategoryName: "幻想藥水",
    promotion: false,
    priceHistory: prices.map((price, i) => ({ price, date: `2026-12-${18 - i}T00:00:00.000Z` })),
    ...rest,
  };
}
