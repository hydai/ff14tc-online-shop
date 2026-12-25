"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { ReactNode } from "react";
import type { SyncStatus } from "@/lib/profileStore";
import type { Market } from "@/types";
import { currencyLabel, formatAmount } from "@/lib/priceUtils";
import { CrystalIcon, HeartIcon } from "./icons";
import ProgressHud from "./ProgressHud";
import SyncIndicator from "./SyncIndicator";

interface HeaderProps {
  market: Market;
  controls?: ReactNode;
  purchased: number;
  total: number;
  wishlistCount: number;
  wishlistTotalCost: number;
  syncStatus: SyncStatus;
}

export default function Header({
  market, controls, purchased, total, wishlistCount, wishlistTotalCost, syncStatus,
}: HeaderProps) {
  const { text, language } = useStoreLanguage();
  const tc = market.store === "tc";
  return (
    <header className="relative z-40 border-b-[3px] border-gold bg-night-deep desk:sticky desk:top-0">
      <div className="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className={`flex items-center gap-3 leading-[1.1] font-black ${
            language === "en" ? "text-[clamp(18px,5.6vw,22px)]" : "text-[26px]"
          }`}>
            <span className="inline-flex -skew-x-12 bg-gold py-1.5 pr-4 pl-3 text-gold-ink shadow-offset">
              <span className="inline-flex skew-x-12 items-center gap-2">
                <CrystalIcon variant="brand" />
                {tc ? "水晶商城" : text.store}
              </span>
            </span>
            <span className="tracking-[0.04em]">{text.list}</span>
          </h1>
          <div className="flex items-center gap-x-3 desk:flex-col desk:items-start">
            <span className="font-display text-[15px] font-extrabold tracking-[0.12em] text-mist">
              {tc ? "FFXIV TC" : "FFXIV GLOBAL"}
            </span>
            <SyncIndicator status={syncStatus} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 sm:gap-x-4">
          <ProgressHud purchased={purchased} total={total} />
          {/* 44px outer height, level with the profile button. */}
          <div className="flex h-11 items-center gap-1.5 border-2 border-gold/22 bg-panel px-2 sm:gap-2 sm:px-3.5">
            {/* Fill only; the cards draw the same heart with an outline. */}
            <HeartIcon filled className="size-4 stroke-0 text-gold" />
            <span className="text-[13px] font-bold text-mist">
              {text.wishes} <b className="font-black text-parchment">{wishlistCount.toLocaleString("en-US")}</b>{text.unit && ` ${text.unit}`}
            </span>
            <span className="font-display text-[22px] font-black text-gold">
              {formatAmount(wishlistTotalCost, market.currency)}
            </span>
            <span className="text-[13px] font-bold text-mist">{currencyLabel(market.currency)}</span>
          </div>
          {controls}
        </div>
      </div>
    </header>
  );
}
