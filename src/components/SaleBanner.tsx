"use client";

import type { SaleSummary } from "@/lib/catalogStats";

interface SaleBannerProps {
  summary: SaleSummary;
  snapshot: boolean;
  active: boolean;
  onToggle: () => void;
}

export default function SaleBanner({ summary, snapshot, active, onToggle }: SaleBannerProps) {
  return (
    <section
      aria-label="降價商品"
      className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-aether py-3 pr-3.5 pl-5 text-aether-ink"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5 sm:gap-x-4">
        <span className="font-display text-[30px] leading-none font-black sm:text-[38px]">
          {summary.figure}
        </span>
        {/* `normal`, as in the design mockup: Tailwind's 1.5 would add 1.5px to the banner once it wraps. */}
        <span className="text-base leading-[normal] font-black sm:text-[19px]">
          {summary.count.toLocaleString("en-US")} {snapshot ? "件特價商品" : "件商品降價中"}
        </span>
      </div>
      {/* The label names the next action, so there is no aria-pressed: a screen reader would read 「顯示全部商品，已按下」. */}
      {/* The focus ring is night here: the default aether ring would vanish against the aether banner. */}
      <button
        type="button"
        onClick={onToggle}
        className="h-11 -skew-x-12 cursor-pointer bg-night px-5 text-[15px] font-black text-aether focus-visible:outline-night"
      >
        <span className="inline-block skew-x-12">
          {active ? "顯示全部商品" : "只看降價商品"}
        </span>
      </button>
    </section>
  );
}
