"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { ReactNode } from "react";
import type { SyncStatus } from "@/lib/profileStore";
import type { Market } from "@/types";
import { currencyLabel, formatAmount } from "@/lib/priceUtils";
import { CrystalIcon, HeartIcon } from "./icons";
import ProgressHud from "./ProgressHud";
import SyncIndicator from "./SyncIndicator";

const updateTime = new Intl.DateTimeFormat("zh-TW", {
  timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function formatUpdateTime(iso: string) {
  // ICU versions differ on the separator between date and time during hydration.
  const parts = Object.fromEntries(updateTime.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
}

interface HeaderProps {
  market: Market;
  crawledAt: string;
  controls?: ReactNode;
  purchased: number;
  total: number;
  wishlistCount: number;
  wishlistTotalCost: number;
  syncStatus: SyncStatus;
}

export default function Header({
  market, crawledAt, controls, purchased, total, wishlistCount, wishlistTotalCost, syncStatus,
}: HeaderProps) {
  const { text, language } = useStoreLanguage();
  const tc = market.store === "tc";
  return (
    <header className="relative z-40 border-b-[3px] border-gold bg-night-deep desk:sticky desk:top-0">
      <div className="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
        <div className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-3 sm:w-auto sm:gap-x-5">
          <h1 className={`flex items-center gap-2 leading-[1.1] font-black sm:gap-3 ${
            language === "en" ? "text-[clamp(14px,4vw,17px)] sm:text-[22px]" : "text-[clamp(16px,4.7vw,20px)] sm:text-[26px]"
          }`}>
            <span className="inline-flex -skew-x-12 bg-gold px-2 py-1.5 text-gold-ink shadow-offset sm:pr-4 sm:pl-3">
              <span className="inline-flex skew-x-12 items-center gap-1 sm:gap-2">
                <CrystalIcon variant="brand" />
                {tc ? "水晶商城" : text.store}
              </span>
            </span>
            <span className="tracking-[0.04em]">{text.list}</span>
          </h1>
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-x-2 sm:gap-x-3">
              <span className="font-display text-sm font-extrabold tracking-[0.1em] text-mist sm:text-[15px]">
                FFXIV<span className="max-[380px]:hidden">{tc ? " TC" : " GLOBAL"}</span>
              </span>
              <SyncIndicator status={syncStatus} />
            </div>
            {crawledAt && (
              <time dateTime={crawledAt} title={`UTC+8 · ${text.date}`}
                className="text-[11px] font-medium whitespace-nowrap text-mist tabular-nums sm:text-xs">
                <span className="max-[380px]:sr-only">{text.updated} </span>{formatUpdateTime(crawledAt)}
              </time>
            )}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-x-2 gap-y-3 sm:w-auto sm:gap-x-4">
          <ProgressHud purchased={purchased} total={total} />
          {/* 44px outer height, level with the profile button. */}
          <div className="flex h-11 items-center gap-1.5 border-2 border-gold/22 bg-panel px-2 sm:gap-2 sm:px-3.5">
            {/* Fill only; the cards draw the same heart with an outline. */}
            <HeartIcon filled className="size-4 stroke-0 text-gold" />
            <span className="text-[13px] font-bold text-mist">
              <span className={tc ? "" : "max-sm:sr-only"}>{text.wishes} </span><b className="font-black text-parchment">{wishlistCount.toLocaleString("en-US")}</b>{text.unit && ` ${text.unit}`}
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
