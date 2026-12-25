"use client";

import type { CatalogItem, Market } from "@/types";
import ItemCard from "./ItemCard";

interface ItemGridProps {
  market: Market;
  items: CatalogItem[];
  purchased: ReadonlySet<string>;
  wishlist: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleWishlist: (id: string) => void;
  onReset: () => void;
}

export default function ItemGrid({ market, items, purchased, wishlist, onToggle, onToggleWishlist, onReset }: ItemGridProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-parchment/20 bg-panel px-5 py-[72px] text-center">
        {/* `normal`, as in the design mockup: Tailwind's 1.5 makes the line a pixel taller. */}
        <p className="text-[22px] leading-[normal] font-black">找不到符合條件的商品</p>
        <button
          type="button"
          onClick={onReset}
          className="h-11 -skew-x-12 cursor-pointer bg-gold px-5 text-[15px] font-black text-gold-ink"
        >
          <span className="inline-block skew-x-12">清除所有篩選</span>
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(150px,14vw,196px),1fr))] gap-[clamp(12px,1.4vw,18px)]">
      {items.map((item) => (
        <ItemCard
          key={item.id}
          market={market}
          item={item}
          purchased={purchased.has(item.id)}
          isWishlisted={wishlist.has(item.id)}
          onToggle={() => onToggle(item.id)}
          onToggleWishlist={() => onToggleWishlist(item.id)}
        />
      ))}
    </div>
  );
}
