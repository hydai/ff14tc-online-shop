"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { Market } from "@/types";
import { currencyLabel, formatAmount } from "@/lib/priceUtils";
import { CrystalIcon, HeartIcon } from "./icons";
import ProgressHud from "./ProgressHud";
import SyncIndicator, { type StorageStatus } from "./SyncIndicator";

interface HeaderProps {
  market: Market;
  controls?: ReactNode;
  purchased: number;
  total: number;
  wishlistCount: number;
  wishlistTotalCost: number;
  syncStatus: StorageStatus;
}

export default function Header({
  market, controls, purchased, total, wishlistCount, wishlistTotalCost, syncStatus,
}: HeaderProps) {
  const tc = market.store === "tc";
  return (
    <header className="relative z-40 border-b-[3px] border-gold bg-night-deep desk:sticky desk:top-0">
      <div className="shell flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="flex items-center gap-3 text-[26px] leading-[1.1] font-black">
            <span className="inline-flex -skew-x-12 bg-gold py-1.5 pr-4 pl-3 text-gold-ink shadow-offset">
              <span className="inline-flex skew-x-12 items-center gap-2">
                <CrystalIcon variant="brand" />
                {tc ? "水晶商城" : "線上商城"}
              </span>
            </span>
            <span className="tracking-[0.04em]">清單</span>
          </h1>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-x-3 desk:flex-col desk:items-start">
              <span className="font-display text-[15px] font-extrabold tracking-[0.12em] text-mist">
                {tc ? "FFXIV TC" : "FFXIV GLOBAL"}
              </span>
              <SyncIndicator status={syncStatus} />
            </div>
            <Link
              href={tc ? "/global/" : "/"}
              prefetch={false}
              className="inline-flex min-h-11 items-center text-sm font-bold text-aether-text hover:underline"
            >
              {tc ? "前往國際服" : "回繁中服"}
            </Link>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 sm:gap-x-4">
          <ProgressHud purchased={purchased} total={total} />
          {/* 44px outer height, level with the profile button. */}
          <div className="flex h-11 items-center gap-1.5 border-2 border-gold/22 bg-panel px-2 sm:gap-2 sm:px-3.5">
            {/* Fill only; the cards draw the same heart with an outline. */}
            <HeartIcon filled className="size-4 stroke-0 text-gold" />
            <span className="text-[13px] font-bold text-mist">
              願望 <b className="font-black text-parchment">{wishlistCount.toLocaleString("en-US")}</b> 件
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
