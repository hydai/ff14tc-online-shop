"use client";

import { useSyncExternalStore } from "react";
import Storefront from "@/components/Storefront";
import { useGlobalList } from "@/hooks/useGlobalList";
import type { GlobalCatalog } from "@/lib/items";
import data from "../../../data/global.json";

const catalogs = data as Record<"jp" | "us", GlobalCatalog>;

function subscribeRegion(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export default function GlobalStorefront() {
  const region = useSyncExternalStore(
    subscribeRegion,
    () => window.location.hash === "#us" ? "us" : "jp",
    () => "jp" as const,
  );
  const { purchased, wishlist, toggle, local } = useGlobalList();

  return (
    <Storefront
      catalog={catalogs[region]}
      purchased={purchased}
      wishlist={wishlist}
      onTogglePurchased={(id) => toggle("purchased", id)}
      onToggleWishlist={(id) => toggle("wishlist", id)}
      syncStatus={local ? "local" : "temporary"}
      headerControls={
        <nav aria-label="國際服商城地區" className="flex gap-1.5">
          {(["jp", "us"] as const).map((key) => (
            <a
              key={key}
              href={`#${key}`}
              aria-current={region === key ? "true" : undefined}
              className="inline-flex h-11 items-center gap-1 border-2 border-gold/30 bg-panel px-2 text-sm font-black hover:border-gold aria-current:border-gold aria-current:bg-gold aria-current:text-gold-ink sm:px-3"
            >
              {key === "jp" ? "日區" : "美區"}
              <span className="font-display text-base">{catalogs[key].market.currency}</span>
            </a>
          ))}
        </nav>
      }
    />
  );
}
