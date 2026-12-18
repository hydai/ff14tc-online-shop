"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { getAllItems, getMainCategories, getSubCategories } from "@/lib/items";
import { usePurchased } from "@/hooks/usePurchased";
import { useWishlist } from "@/hooks/useWishlist";
import { init as initProfileStore } from "@/lib/profileStore";
import { useSync } from "@/hooks/useSync";
import { getCategoryCounts, getSaleSummary } from "@/lib/catalogStats";
import { hasPriceDropped } from "@/lib/priceUtils";
import Header from "@/components/Header";
import SearchBar from "@/components/SearchBar";
import Switch from "@/components/Switch";
import SaleBanner from "@/components/SaleBanner";
import CategoryFilter from "@/components/CategoryFilter";
import ItemGrid from "@/components/ItemGrid";

const allItems = getAllItems();
const mainCategories = getMainCategories();
const saleSummary = getSaleSummary(allItems);
const categoryCounts = getCategoryCounts(allItems);

export default function Home() {
  const [search, setSearch] = useState("");
  const [selectedMain, setSelectedMain] = useState("");
  const [selectedSub, setSelectedSub] = useState("");
  const [hidePurchased, setHidePurchased] = useState(false);
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [showPriceDropOnly, setShowPriceDropOnly] = useState(false);

  useEffect(() => {
    initProfileStore();
  }, []);

  const { purchasedCount, toggle: togglePurchased, isPurchased } = usePurchased();
  const { wishlistCount, toggle: toggleWishlist, isWishlisted } = useWishlist();
  const { syncStatus } = useSync();

  const subCategories = useMemo(
    () => (selectedMain ? getSubCategories(selectedMain) : []),
    [selectedMain]
  );

  const handleMainChange = (id: string) => {
    setSelectedMain(id);
    setSelectedSub("");
  };

  const countLineRef = useRef<HTMLParagraphElement>(null);

  const resetFilters = () => {
    setSearch("");
    setSelectedMain("");
    setSelectedSub("");
    setHidePurchased(false);
    setShowWishlistOnly(false);
    setShowPriceDropOnly(false);
    // The pressed button is about to unmount; the count line states the result. Not the search box: on phones that opens the keyboard.
    countLineRef.current?.focus();
  };

  const wishlistTotalCost = useMemo(() => {
    return allItems
      .filter((item) => isWishlisted(item.id))
      .reduce((sum, item) => sum + item.price, 0);
  }, [isWishlisted]);

  const filtered = useMemo(() => {
    return allItems.filter((item) => {
      if (search && !item.name.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (selectedMain && item.mainCategoryId !== selectedMain) {
        return false;
      }
      if (selectedSub && item.subCategoryId !== selectedSub) {
        return false;
      }
      if (hidePurchased && isPurchased(item.id)) {
        return false;
      }
      if (showWishlistOnly && !isWishlisted(item.id)) {
        return false;
      }
      if (showPriceDropOnly && !hasPriceDropped(item)) {
        return false;
      }
      return true;
    });
  }, [search, selectedMain, selectedSub, hidePurchased, showWishlistOnly, showPriceDropOnly, isPurchased, isWishlisted]);

  return (
    <div className="min-h-screen">
      <Header
        purchased={purchasedCount}
        total={allItems.length}
        wishlistCount={wishlistCount}
        wishlistTotalCost={wishlistTotalCost}
        syncStatus={syncStatus}
      />
      <main className="shell flex flex-col gap-[18px] pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <SearchBar value={search} onChange={setSearch} />
          <Switch
            label="隱藏已購買"
            checked={hidePurchased}
            onChange={setHidePurchased}
            tone="parchment"
          />
          <Switch
            label="只看願望清單"
            checked={showWishlistOnly}
            onChange={setShowWishlistOnly}
            tone="gold"
          />
        </div>

        {saleSummary && (
          <SaleBanner
            summary={saleSummary}
            active={showPriceDropOnly}
            onToggle={() => setShowPriceDropOnly((on) => !on)}
          />
        )}

        <CategoryFilter
          mainCategories={mainCategories}
          subCategories={subCategories}
          selectedMain={selectedMain}
          selectedSub={selectedSub}
          counts={categoryCounts}
          onMainChange={handleMainChange}
          onSubChange={setSelectedSub}
        />

        {/* `normal`, as in the design mockup: Tailwind's 1.5 makes the line 27.5px tall, which puts the grid on a half pixel. */}
        <p ref={countLineRef} tabIndex={-1} className="flex items-baseline gap-2 text-[13px] leading-[normal] font-bold text-mist">
          <span>顯示</span>
          <span className="font-display text-[26px] leading-none font-black text-parchment">
            {filtered.length.toLocaleString("en-US")}
          </span>
          <span>/ {allItems.length.toLocaleString("en-US")} 件商品</span>
        </p>

        <ItemGrid
          items={filtered}
          isPurchased={isPurchased}
          isWishlisted={isWishlisted}
          onToggle={togglePurchased}
          onToggleWishlist={toggleWishlist}
          onReset={resetFilters}
        />
      </main>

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
