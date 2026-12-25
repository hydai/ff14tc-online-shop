import type { Metadata } from "next";
import tc from "../../../data/items.json";
import mapping from "../../../data/product-mapping.json";
import GlobalStorefront from "./GlobalStorefront";

// Join the reviewed IDs during static export. Only the names keyed by Global
// ID cross the client boundary, without Taiwan prices, URLs or product IDs.
const links: Readonly<Record<string, string>> = mapping;
const traditionalNames: Record<string, string> = {};
for (const { id, name } of tc.items) {
  const globalId = links[id];
  if (globalId) traditionalNames[globalId] = name;
}

export const metadata: Metadata = {
  title: "FFXIV 國際服線上商城清單",
  description: "查看 FFXIV 國際服日區與美區商品、價格和優惠，記錄已購買的商品與願望清單。",
};

export default function GlobalPage() {
  return (
    <div className="min-h-screen">
      <GlobalStorefront traditionalNames={traditionalNames} />
      <footer className="shell pt-14 pb-11 text-xs leading-[1.8] text-dim">
        <p>FINAL FANTASY XIV © SQUARE ENIX</p>
      </footer>
    </div>
  );
}
