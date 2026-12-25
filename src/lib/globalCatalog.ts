import type { GlobalItem, GlobalMarket } from "@/types";
import type { GlobalCatalog } from "./items";

// One localized snapshot, with category membership already resolved.
// Transport and pagination are outside the catalog layer.
export interface GlobalSnapshot {
  market: GlobalMarket;
  crawledAt: string;
  categories: {
    id: number;
    name: string;
    subCategories: { id: number; name: string }[];
  }[];
  products: {
    id: number;
    skuId: string;
    name: string;
    thumbnailUrl: string;
    distributionType: 1 | 2;
    categoryId: number;
    subCategoryId: number | null;
    currency: GlobalMarket["currency"];
    price: number;
    salePrice: number | null;
  }[];
}

function validAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount >= 0;
}

export function createGlobalCatalog(snapshot: GlobalSnapshot, previous?: GlobalCatalog): GlobalCatalog {
  const { market, crawledAt, products } = snapshot;
  const { lang, currency } = market;
  if (previous && previous.market.currency !== market.currency) {
    throw new Error("Price history must use the same currency");
  }

  const categories = snapshot.categories.map((main) => ({
    id: String(main.id),
    name: main.name,
    subCategories: main.subCategories.map((sub) => ({ id: String(sub.id), name: sub.name })),
  }));
  const prior = new Map(previous?.items.map((item) => [item.id, item]));
  const priorIds = new Map(previous?.items.map((item) => [item.skuId, item.id]));
  const ids = new Set<number>();
  const skus = new Set<string>();
  const items = products.map((product): GlobalItem => {
    const id = `global:${product.id}` as const;
    const old = prior.get(id);
    const oldId = priorIds.get(product.skuId);
    if (
      !Number.isSafeInteger(product.id) || product.id <= 0 || !product.skuId.trim() ||
      ids.has(product.id) || skus.has(product.skuId) ||
      (old && old.skuId !== product.skuId) || (oldId && oldId !== id)
    ) {
      throw new Error(`Conflicting product identity for ${id}`);
    }
    ids.add(product.id);
    skus.add(product.skuId);

    const main = categories.find((c) => c.id === String(product.categoryId));
    const sub = main?.subCategories.find((c) => c.id === String(product.subCategoryId));
    if (!main || (product.subCategoryId !== null && !sub)) {
      throw new Error(`Unknown category for ${id}`);
    }

    const { price: regularPrice, salePrice } = product;
    if (
      product.currency !== currency || !validAmount(regularPrice) ||
      (salePrice !== null && (!validAmount(salePrice) || salePrice >= regularPrice))
    ) {
      throw new Error(`Invalid ${currency} price for ${id}`);
    }

    const price = salePrice ?? regularPrice;
    const history = old?.priceHistory ?? [];
    return {
      id,
      skuId: product.skuId,
      name: product.name,
      imageUrl: product.thumbnailUrl,
      detailUrl: `https://store.finalfantasyxiv.com/ffxivstore/${lang}/product/${product.id}?lang=${lang}&currency=${currency}`,
      delivery: product.distributionType === 1 ? "account" : "character",
      mainCategoryId: main.id,
      mainCategoryName: main.name,
      subCategoryId: sub?.id ?? "",
      subCategoryName: sub?.name ?? "",
      regularPrice,
      price,
      promotion: salePrice !== null,
      priceHistory: old?.price === price ? history : [{ price, date: crawledAt }, ...history],
    };
  });

  return { market, crawledAt, items, categories };
}
