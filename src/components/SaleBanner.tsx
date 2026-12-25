"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { SaleSummary } from "@/lib/catalogStats";

interface SaleBannerProps {
  summary: SaleSummary;
  snapshot: boolean;
  active: boolean;
  onToggle: () => void;
}

export default function SaleBanner({ summary, snapshot, active, onToggle }: SaleBannerProps) {
  const { text } = useStoreLanguage();
  return (
    <section
      aria-label={text.sales}
      className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-aether py-3 pr-3.5 pl-5 text-aether-ink ${
        snapshot ? "max-sm:gap-x-2 max-sm:pl-3" : ""
      }`}
    >
      <div className={`flex flex-wrap items-baseline gap-x-4 gap-y-1.5 ${snapshot ? "max-sm:flex-col max-sm:gap-x-2" : ""}`}>
        <span className={`font-display text-[38px] leading-none font-black ${snapshot ? "max-sm:text-[30px]" : ""}`}>
          {summary.figure}
        </span>
        {/* `normal`, as in the design mockup: Tailwind's 1.5 would add 1.5px to the banner once it wraps. */}
        <span className={`text-[19px] leading-[normal] font-black ${snapshot ? "max-sm:text-base" : ""}`}>
          {snapshot ? text.onSale(summary.count.toLocaleString("en-US")) : `${summary.count.toLocaleString("en-US")} 件商品降價中`}
        </span>
      </div>
      {/* The label names the next action, so there is no aria-pressed: a screen reader would read 「顯示全部商品，已按下」. */}
      {/* The focus ring is night here: the default aether ring would vanish against the aether banner. */}
      <button
        type="button"
        onClick={onToggle}
        className={`h-11 -skew-x-12 cursor-pointer bg-night px-5 text-[15px] font-black text-aether focus-visible:outline-night ${
          snapshot ? "max-sm:px-3 max-sm:text-sm" : ""
        }`}
      >
        <span className="inline-block skew-x-12">
          {active ? text.showAll : text.saleOnly}
        </span>
      </button>
    </section>
  );
}
