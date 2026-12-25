"use client";

import { useEffect } from "react";
import data from "../../data/items.json";
import Storefront from "@/components/Storefront";
import ProfileManager from "@/components/ProfileManager";
import { createTcCatalog } from "@/lib/items";
import { usePurchased } from "@/hooks/usePurchased";
import { useWishlist } from "@/hooks/useWishlist";
import { init as initProfileStore } from "@/lib/profileStore";
import { useSync } from "@/hooks/useSync";

const catalog = createTcCatalog(data);

export default function Home() {
  useEffect(() => {
    initProfileStore();
  }, []);

  const { purchased, toggle: togglePurchased } = usePurchased();
  const { wishlist, toggle: toggleWishlist } = useWishlist();
  const { syncStatus } = useSync();

  return (
    <div className="min-h-screen">
      <Storefront
        catalog={catalog}
        purchased={purchased}
        wishlist={wishlist}
        onTogglePurchased={togglePurchased}
        onToggleWishlist={toggleWishlist}
        syncStatus={syncStatus}
        profileControls={<ProfileManager />}
      />

      <footer className="shell pt-14 pb-11 text-xs leading-[1.8] text-dim">
        <div aria-hidden="true" className="mb-[18px] flex gap-1.5">
          <span className="h-2 w-12 -skew-x-20 bg-gold" />
          <span className="h-2 w-[22px] -skew-x-20 bg-aether" />
          <span className="h-2 w-2.5 -skew-x-20 bg-parchment" />
        </div>
        <p>FINAL FANTASY XIV © SQUARE ENIX</p>
        <p>Published by USERJOY Technology Co., Ltd. Jointly Published by NADA HOLDINGS.</p>
        <p className="max-w-[900px]">
          FINAL FANTASY is a registered trademark of Square Enix Holdings Co., Ltd.
          All FINAL FANTASY XIV content and materials are trademarks and copyrights of Square Enix or its licensors.
          This site is not affiliated with or endorsed by Square Enix, USERJOY Technology, or NADA HOLDINGS.
        </p>
        <p className="pt-1.5">
          Source code licensed under{" "}
          <a
            href="https://github.com/hydai/ff14tc-online-shop/blob/master/LICENSE"
            className="text-gold underline hover:text-gold-light"
            target="_blank"
            rel="noopener noreferrer"
          >
            Apache-2.0
          </a>
        </p>
      </footer>
    </div>
  );
}
