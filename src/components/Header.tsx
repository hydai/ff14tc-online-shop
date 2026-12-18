"use client";

import type { SyncStatus } from "@/hooks/useSync";
import { CrystalIcon, HeartIcon } from "./icons";
import ProfileManager from "./ProfileManager";
import ProgressHud from "./ProgressHud";
import SyncIndicator from "./SyncIndicator";

interface HeaderProps {
  purchased: number;
  total: number;
  wishlistCount: number;
  wishlistTotalCost: number;
  syncStatus: SyncStatus;
}

export default function Header({ purchased, total, wishlistCount, wishlistTotalCost, syncStatus }: HeaderProps) {
  return (
    <header className="relative z-40 border-b-[3px] border-gold bg-night-deep desk:sticky desk:top-0">
      <div className="shell flex flex-wrap items-center justify-between gap-x-7 gap-y-4 py-4">
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
          <h1 className="flex items-center gap-3 text-[26px] leading-[1.1] font-black">
            <span className="inline-flex -skew-x-12 bg-gold py-1.5 pr-4 pl-3 text-gold-ink shadow-offset">
              <span className="inline-flex skew-x-12 items-center gap-2">
                <CrystalIcon variant="brand" />
                水晶商城
              </span>
            </span>
            <span className="tracking-[0.04em]">清單</span>
          </h1>
          <span className="font-display text-[15px] font-extrabold tracking-[0.12em] text-mist">
            FFXIV TC
          </span>
          <SyncIndicator status={syncStatus} />
        </div>
        <div className="flex flex-wrap items-center gap-x-[22px] gap-y-3.5">
          <ProgressHud purchased={purchased} total={total} />
          {/* 44px outer height, level with the profile button. */}
          <div className="flex h-11 items-center gap-2 border-2 border-gold/22 bg-panel px-3.5">
            {/* Fill only; the cards draw the same heart with an outline. */}
            <HeartIcon filled className="size-4 stroke-0 text-gold" />
            <span className="text-[13px] font-bold text-mist">
              願望 <b className="font-black text-parchment">{wishlistCount.toLocaleString("en-US")}</b> 件
            </span>
            <span className="font-display text-[22px] font-black text-gold">
              {wishlistTotalCost.toLocaleString("en-US")}
            </span>
            <span className="text-[13px] font-bold text-mist">水晶</span>
          </div>
          <ProfileManager />
        </div>
      </div>
    </header>
  );
}
