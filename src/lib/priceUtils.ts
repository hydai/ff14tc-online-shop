import type { CatalogItem, Market, StoreItem } from "@/types";

const whole = new Intl.NumberFormat("en-US");
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatAmount(amount: number, currency: Market["currency"]): string {
  return currency === "crystal" || currency === "JPY"
    ? whole.format(amount)
    : decimal.format(amount / 100);
}

export function currencyLabel(currency: Market["currency"]): string {
  return currency === "crystal" ? "水晶" : currency;
}

export function getPreviousPrice(item: StoreItem): number | null {
  if (item.priceHistory.length < 2) return null;
  return item.priceHistory[1].price;
}

export function hasPriceDropped(item: StoreItem): boolean {
  const prev = getPreviousPrice(item);
  return prev !== null && item.price < prev;
}

export function hasPriceIncreased(item: StoreItem): boolean {
  const prev = getPreviousPrice(item);
  return prev !== null && item.price > prev;
}

export function hasPriceChanged(item: StoreItem): boolean {
  return hasPriceDropped(item) || hasPriceIncreased(item);
}

// TC infers sales from the last change. Global quotes a regular price
// even on the first observation and after a promotion ends.
export function getComparisonPrice(item: CatalogItem): number | null {
  const reference = "regularPrice" in item ? item.regularPrice : getPreviousPrice(item);
  return reference === item.price ? null : reference;
}

export function isOnSale(item: CatalogItem): boolean {
  const reference = getComparisonPrice(item);
  return reference !== null && item.price < reference;
}

export function getComparisonPercent(item: CatalogItem): number | null {
  const reference = getComparisonPrice(item);
  if (reference === null || reference === 0) return null;
  return Math.round(((item.price - reference) / reference) * 100);
}

// A change that rounds to 0% still counts as changed, but gets no badge.
export function getPriceBadgeLabel(item: CatalogItem): string | null {
  const percent = getComparisonPercent(item);
  if (percent === null || percent === 0) return null;
  return percent < 0 ? `−${Math.abs(percent)}%` : `↑ +${percent}%`;
}
