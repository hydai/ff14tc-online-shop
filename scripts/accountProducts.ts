import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Markets = Record<"jp" | "us", { items: { id: string; delivery: string }[] }>;

// The Worker needs only the public IDs, not the full prices and translations.
export function accountProducts(catalogs: Markets) {
  const items = [...catalogs.jp.items, ...catalogs.us.items];
  const ids = new Set(items.filter((item) => item.delivery === "account").map((item) => item.id));
  if (items.some((item) => item.delivery !== "account" && ids.has(item.id))) {
    throw new Error("Conflicting delivery scope in Global catalogs");
  }
  return [...ids].sort();
}

if (require.main === module) {
  const file = join(__dirname, "../data/global.json");
  const ids = accountProducts(JSON.parse(readFileSync(file, "utf8")));
  writeFileSync(join(__dirname, "../worker/src/account-products.json"), JSON.stringify(ids, null, 2) + "\n");
}
