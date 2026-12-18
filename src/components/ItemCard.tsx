"use client";

import { memo } from "react";
import type { StoreItem } from "@/types";
import { getPreviousPrice, getPriceBadgeLabel, hasPriceChanged, hasPriceDropped } from "@/lib/priceUtils";
import { CheckIcon, CrystalIcon, ExternalLinkIcon, HeartIcon } from "./icons";

interface ItemCardProps {
  item: StoreItem;
  purchased: boolean;
  isWishlisted: boolean;
  onToggle: (id: string) => void;
  onToggleWishlist: (id: string) => void;
}

// The square inside a card button while the button is off.
const SQUARE_OFF = "border-parchment/30 bg-night/72 text-parchment";

interface CardButtonProps {
  on: boolean;
  squareOn: string;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}

// The wish and the purchase button: a 44px target around a 34px square, which takes `squareOn` while the button is on.
function CardButton({ on, squareOn, label, onClick, children }: CardButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="group/btn grid size-11 cursor-pointer place-items-center"
    >
      <span
        className={`grid size-[34px] place-items-center rounded-md border-2 group-hover/btn:border-gold ${
          on ? squareOn : SQUARE_OFF
        }`}
      >
        {children}
      </span>
    </button>
  );
}

function ItemCard({ item, purchased, isWishlisted, onToggle, onToggleWishlist }: ItemCardProps) {
  const dropped = hasPriceDropped(item);
  const badgeLabel = getPriceBadgeLabel(item);
  const previousPrice = hasPriceChanged(item) ? getPreviousPrice(item) : null;
  const price = item.price.toLocaleString("en-US");
  // The link shows only an icon, so its title names it for screen readers and is its tooltip.
  // With an aria-label as well, Chromium would read the same text again as the description.
  const storeLabel = `前往官網購買：${item.name}（另開分頁）`;

  // Purchased wins: a purchased item's price is dim even when it dropped.
  const priceColour = purchased ? "text-dim" : dropped ? "text-aether-light" : "text-parchment";

  return (
    <article
      className={`group relative flex flex-col rounded bg-panel ring-1 ring-gold/16 transition-[translate,rotate,background-color] duration-[180ms] hover:bg-panel-hover motion-safe:hover:-translate-y-1 motion-safe:hover:-rotate-[0.5deg] ${
        isWishlisted ? "outline-2 outline-gold" : ""
      }`}
    >
      {/* The badge and the buttons are placed on this wrapper, so the image box can clip the image and the purchased band while the badge hangs below it. */}
      <div className="relative">
        <div className="relative aspect-[4/3] overflow-hidden rounded-t bg-night-deep">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.imageUrl}
            alt={item.name}
            loading="lazy"
            className={`size-full object-cover transition-[scale] duration-[400ms] motion-safe:group-hover:scale-[1.06] ${
              purchased ? "grayscale-90 brightness-50" : ""
            }`}
          />
          {purchased && (
            <span className="absolute -inset-x-[10%] top-[46%] flex -rotate-8 items-center justify-center gap-2 bg-parchment py-1.5 text-sm font-black tracking-[0.3em] text-night shadow-band">
              <CheckIcon className="size-3.5" strokeWidth={3.2} />
              已購買
            </span>
          )}
        </div>
        {badgeLabel && previousPrice !== null && (
          <span
            title={`原價 ${previousPrice.toLocaleString("en-US")} 水晶, 現價 ${price} 水晶`}
            className={`absolute -bottom-3 left-2.5 -skew-x-12 px-2.5 py-px font-display text-xl leading-[1.15] font-black shadow-badge ${
              dropped ? "bg-aether text-aether-ink" : "bg-tag text-parchment"
            }`}
          >
            {badgeLabel}
          </span>
        )}
        {/* Each label names what a press does next, so the buttons carry no aria-pressed. */}
        <div className="absolute top-0.5 right-0.5 flex">
          <CardButton
            on={isWishlisted}
            squareOn="border-gold bg-gold text-gold-ink"
            label={isWishlisted ? `移出願望清單：${item.name}` : `加入願望清單：${item.name}`}
            onClick={() => onToggleWishlist(item.id)}
          >
            <HeartIcon filled={isWishlisted} className="size-4" />
          </CardButton>
          <CardButton
            on={purchased}
            squareOn="border-parchment bg-parchment text-night"
            label={purchased ? `取消已購買：${item.name}` : `標記已購買：${item.name}`}
            onClick={() => onToggle(item.id)}
          >
            <CheckIcon className="size-4" />
          </CardButton>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 px-3 pt-[22px] pb-3">
        {/* `normal` rather than Tailwind's 1.5, which makes the tag, and so every card, half a pixel taller. */}
        <span className="-skew-x-12 self-start bg-tag px-2 py-0.5 text-[11px] leading-[normal] font-black tracking-[0.06em] text-silver">
          <span className="inline-block skew-x-12">{item.subCategoryName}</span>
        </span>
        <h3
          className={`line-clamp-2 min-h-[2.8em] text-[15px] leading-[1.4] font-black wrap-anywhere ${
            purchased ? "text-dim" : "text-parchment"
          }`}
        >
          {item.name}
        </h3>
        <div className="mt-auto flex items-center justify-between gap-2">
          {/* On the narrowest cards (150px) the two widest sale prices leave no room for the link, so there the struck price wraps under the price. */}
          <div className="flex flex-wrap items-center gap-x-2">
            <CrystalIcon variant="price" />
            <span className={`font-display text-[28px] leading-none font-black ${priceColour}`}>{price}</span>
            <span className="sr-only">水晶</span>
            {previousPrice !== null && (
              <>
                <span className="sr-only">原價</span>
                <s className="font-display text-[17px] font-bold text-dim">{previousPrice.toLocaleString("en-US")}</s>
              </>
            )}
          </div>
          {/* The crawler keeps detailUrl on the listing that is live now, so a sale opens the sale page.
              The padding makes a 44px target around the 20px icon, and the negative margins keep it out of the layout. */}
          {item.detailUrl && (
            <a
              href={item.detailUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={storeLabel}
              className={`-m-3 grid shrink-0 p-3 hover:text-gold ${purchased ? "text-dim" : "text-parchment"}`}
            >
              <ExternalLinkIcon className="size-5" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

// Memoised, so a toggle re-renders only the card it changes. The callbacks take the id, so the grid can hand every card the same stable functions.
export default memo(ItemCard);
