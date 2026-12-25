import type { GlobalSnapshot } from "../../src/lib/globalCatalog";

// Invented data for the shared storefront. No external images or API needed.
export function globalFixture(currency: "USD" | "JPY" = "USD"): GlobalSnapshot {
  const jp = currency === "JPY";
  return {
    market: jp
      ? { store: "global", lang: "ja-jp", currency: "JPY" }
      : { store: "global", lang: "en-us", currency: "USD" },
    crawledAt: "2026-12-01T00:00:00Z",
    categories: [
      { id: 9, name: jp ? "騎乗" : "Rides", subCategories: [{ id: 1, name: jp ? "一人乗り" : "Solo" }] },
      { id: 1, name: jp ? "衣装" : "Clothing", subCategories: [] },
    ],
    products: [
      {
        id: 42, skuId: "TEST-42", name: jp ? "暁の剣士の服" : "Daybreak Coat",
        thumbnailUrl: "/file.svg", distributionType: 2, categoryId: 1, subCategoryId: null,
        currency, price: jp ? 1600 : 1200, salePrice: jp ? 1200 : 900,
      },
      {
        id: 73, skuId: "TEST-73", name: jp ? "雲の兎" : "Cloud Rabbit",
        thumbnailUrl: "/globe.svg", distributionType: 1, categoryId: 9, subCategoryId: 1,
        currency, price: jp ? 2500 : 1999, salePrice: null,
      },
      {
        id: 85, skuId: "TEST-85", name: jp ? "星の靴" : "Starlight Boots",
        thumbnailUrl: "/file.svg", distributionType: 2, categoryId: 1, subCategoryId: null,
        currency, price: 0, salePrice: null,
      },
    ],
  };
}
