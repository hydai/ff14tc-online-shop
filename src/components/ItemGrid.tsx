"use client";

import type { StoreItem } from "@/types";
import ItemCard from "./ItemCard";

interface ItemGridProps {
  items: StoreItem[];
  isPurchased: (id: string) => boolean;
  isWishlisted: (id: string) => boolean;
  onToggle: (id: string) => void;
  onToggleWishlist: (id: string) => void;
}

export default function ItemGrid({ items, isPurchased, isWishlisted, onToggle, onToggleWishlist }: ItemGridProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-parchment/20 bg-panel px-5 py-[72px] text-center">
        {/* `normal`, as in the design mockup: Tailwind's 1.5 makes the line a pixel taller. */}
        <p className="text-[22px] leading-[normal] font-black">找不到符合條件的商品</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(150px,14vw,196px),1fr))] gap-[clamp(12px,1.4vw,18px)]">
      {items.map((item) => (
        <ItemCard
          key={item.id}
          item={item}
          purchased={isPurchased(item.id)}
          isWishlisted={isWishlisted(item.id)}
          onToggle={() => onToggle(item.id)}
          onToggleWishlist={() => onToggleWishlist(item.id)}
        />
      ))}
    </div>
  );
}
