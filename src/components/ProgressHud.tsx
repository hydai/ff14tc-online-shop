"use client";

import { useStoreLanguage } from "./StoreLanguage";
import { HUD_SEGMENTS, getHudProgress } from "@/lib/headerDisplay";

interface ProgressHudProps {
  purchased: number;
  total: number;
}

export default function ProgressHud({ purchased, total }: ProgressHudProps) {
  const { text } = useStoreLanguage();
  const { percentText, filledSegments } = getHudProgress(purchased, total);

  return (
    <div className="flex flex-col gap-1.5">
      {/* `normal`, not Tailwind's 1.5, which would add 3px to the header. */}
      <div className="flex items-baseline gap-2 leading-[normal]">
        <span className="font-display text-[40px] leading-[0.9] font-black text-gold">
          {purchased.toLocaleString("en-US")}
        </span>
        <span className="font-display text-[22px] font-extrabold text-dim">
          / {total.toLocaleString("en-US")}
        </span>
        <span className="ml-1 text-[13px] font-bold text-mist">
          {text.purchased} · {percentText}%
        </span>
      </div>
      {/* Indented by 3px, so the skewed bottom-left corner doesn't poke out past the number. */}
      <div aria-hidden="true" className="flex gap-[3px] pl-[3px]">
        {Array.from({ length: HUD_SEGMENTS }, (_, i) => (
          <span
            key={i}
            className={`h-2.5 w-[9px] -skew-x-20 ${
              i < filledSegments ? "bg-gold" : "bg-parchment/14"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
