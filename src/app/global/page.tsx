import type { Metadata } from "next";
import GlobalStorefront from "./GlobalStorefront";

export const metadata: Metadata = {
  title: "FFXIV 國際服線上商城清單",
  description: "查看 FFXIV 國際服日區與美區商品、價格和優惠，記錄已購買的商品與願望清單。",
};

export default function GlobalPage() {
  return (
    <div className="min-h-screen">
      <GlobalStorefront />
      <footer className="shell pt-14 pb-11 text-xs leading-[1.8] text-dim">
        <p>FINAL FANTASY XIV © SQUARE ENIX</p>
      </footer>
    </div>
  );
}
