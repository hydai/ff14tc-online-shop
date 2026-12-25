"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { CatalogItem, Market } from "@/types";
import ItemCard from "./ItemCard";

interface ItemGridProps {
  market: Market;
  items: CatalogItem[];
  compare: boolean;
  rate: number | null;
  purchased: ReadonlySet<string>;
  sharedBy?: ReadonlyMap<string, string>;
  wishlist: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleWishlist: (id: string) => void;
  onReset: () => void;
}

export default function ItemGrid({ market, items, compare, rate, purchased, sharedBy, wishlist, onToggle, onToggleWishlist, onReset }: ItemGridProps) {
  const { text } = useStoreLanguage();
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-parchment/20 bg-panel px-5 py-[72px] text-center">
        {/* `normal`, as in the design mockup: Tailwind's 1.5 makes the line a pixel taller. */}
        <p className="text-[22px] leading-[normal] font-black">{text.noResults}</p>
        <button
          type="button"
          onClick={onReset}
          className="h-11 -skew-x-12 cursor-pointer bg-gold px-5 text-[15px] font-black text-gold-ink"
        >
          <span className="inline-block skew-x-12">{text.clear}</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`grid gap-[clamp(12px,1.4vw,18px)] ${compare
      ? "grid-cols-[repeat(auto-fill,minmax(min(100%,248px),1fr))]"
      : "grid-cols-[repeat(auto-fill,minmax(clamp(150px,14vw,196px),1fr))]"}`}>
      {items.map((item) => (
        <ItemCard
          key={item.id}
          market={market}
          item={item}
          compare={compare}
          rate={rate}
          purchased={purchased.has(item.id)}
          sharedBy={sharedBy?.get(item.id)}
          isWishlisted={wishlist.has(item.id)}
          onToggle={() => onToggle(item.id)}
          onToggleWishlist={() => onToggleWishlist(item.id)}
        />
      ))}
    </div>
  );
}
