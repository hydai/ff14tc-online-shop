import { writeFileSync } from "node:fs";
import { join } from "node:path";
import tc from "../data/items.json";
import global from "../data/global.json";
import mapping from "../data/product-mapping.json";
import review from "../data/product-mapping-review.json";
import { indexQuotes, type GlobalCatalogs, type QuoteIndex } from "../src/lib/regionalPrices";

type Review = { candidates: string[]; reason: string };
type Product = { id: string; name: string; subCategoryName: string };

function csvCell(value: string) {
  // Catalog names are external input. Keep formulas inert when opening the report.
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value;
  return `"${text.replaceAll('"', '""')}"`;
}

// Only reviewed IDs appear in the report. A new listing never inherits a match
// from its title, short code, price, display order or a previous sale URL.
export function productReport(
  items: readonly Product[],
  quotes: QuoteIndex,
  links: Readonly<Record<string, string>>,
  pending: Readonly<Record<string, Review>>,
) {
  const products = new Map(items.map((item) => [item.id, item]));
  if (products.size !== items.length) throw new Error("Duplicate Taiwan product ID");
  const linked = new Set(Object.values(links));
  if (linked.size !== Object.keys(links).length) throw new Error("Duplicate Global target");
  const rows = [[
    "狀態", "繁中分類", "繁體中文", "日本語", "English", "繁中 ID", "Global ID", "SKU", "待確認候選", "備註",
  ]];

  function lookup(id: string) {
    const pair = quotes.get(id);
    const product = pair?.jp ?? pair?.us;
    if (!product) throw new Error(`Unknown Global product ${id}`);
    return { ja: pair?.jp?.name ?? "", en: pair?.us?.name ?? "", sku: product.skuId };
  }

  for (const id of [...Object.keys(links), ...Object.keys(pending)].sort()) {
    const item = products.get(id);
    if (!item) throw new Error(`Unknown Taiwan product ${id}`);
    const base = [item.subCategoryName, item.name];
    if (Object.hasOwn(links, id)) {
      if (Object.hasOwn(pending, id)) throw new Error(`Already linked: ${id}`);
      const target = links[id];
      const { ja, en, sku } = lookup(target);
      rows.push(["已配對", ...base, ja, en, id, target, sku, "", ""]);
    } else {
      const { candidates, reason } = pending[id];
      if (!reason.trim() || new Set(candidates).size !== candidates.length) {
        throw new Error(`Invalid review entry for ${id}`);
      }
      const options = candidates.map((target) => {
        if (linked.has(target)) throw new Error(`Already linked: ${target}`);
        const { ja, en } = lookup(target);
        return [target, ja, en].filter(Boolean).join(" · ");
      });
      rows.push([options.length ? "待確認" : "未找到單品", ...base, "", "", id, "", "", options.join(" ｜ "), reason]);
    }
  }
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

export function savedReport() {
  return productReport(tc.items, indexQuotes(global as GlobalCatalogs), mapping, review);
}

if (require.main === module) {
  const csv = savedReport();
  writeFileSync(join(__dirname, "../docs/product-mapping.csv"), csv);
  const matches = Object.keys(mapping).length;
  const pending = Object.keys(review).length;
  const unreviewed = tc.items.filter(({ id }) => !Object.hasOwn(mapping, id) && !Object.hasOwn(review, id));
  console.log(`${matches} linked, ${pending} unresolved, ${unreviewed.length} unreviewed Taiwan products`);
  for (const item of unreviewed) console.log(item.id, item.name);
}
