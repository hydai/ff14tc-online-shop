"use client";

import { useStoreLanguage } from "./StoreLanguage";
import { useMemo, useRef, useState, type ReactNode } from "react";
import type { SyncStatus } from "@/lib/profileStore";
import StoreSwitcher from "@/components/StoreSwitcher";
import { countTracked, wishlistTotal, type Catalog } from "@/lib/items";
import { getCategoryCounts, getSaleSummary } from "@/lib/catalogStats";
import { isOnSale } from "@/lib/priceUtils";
import { matchesName, normalizeSearch, parseRate } from "@/lib/regionalPrices";
import { ComparisonSummary } from "./PriceComparison";
import Header from "@/components/Header";
import SearchBar from "@/components/SearchBar";
import Switch from "@/components/Switch";
import SaleBanner from "@/components/SaleBanner";
import CategoryFilter from "@/components/CategoryFilter";
import ItemGrid from "@/components/ItemGrid";

interface BrowserProps {
  catalog: Catalog;
  purchased: ReadonlySet<string>;
  wishlist: ReadonlySet<string>;
  onTogglePurchased: (id: string) => void;
  onToggleWishlist: (id: string) => void;
}

interface StorefrontProps extends BrowserProps {
  syncStatus: SyncStatus;
  headerControls?: ReactNode;
}

export default function Storefront({ syncStatus, headerControls, ...browser }: StorefrontProps) {
  const { catalog, purchased, wishlist } = browser;
  const { items, market } = catalog;
  const wishlistTotalCost = useMemo(() => wishlistTotal(catalog, wishlist), [catalog, wishlist]);

  return (
    <>
      <Header
        market={market}
        controls={headerControls}
        purchased={countTracked(market, purchased)}
        total={items.length}
        wishlistCount={countTracked(market, wishlist)}
        wishlistTotalCost={wishlistTotalCost}
        syncStatus={syncStatus}
      />
      {/* Category IDs belong to a store. Currency changes keep the player's filters. */}
      <CatalogBrowser key={market.store} {...browser} />
    </>
  );
}

function CatalogBrowser({ catalog, purchased, wishlist, onTogglePurchased, onToggleWishlist }: BrowserProps) {
  const { items, categories, market } = catalog;
  const { text, quotes } = useStoreLanguage();
  const saleSummary = useMemo(() => getSaleSummary(items, text.upTo), [items, text]);
  const categoryCounts = useMemo(() => getCategoryCounts(items), [items]);
  const [search, setSearch] = useState("");
  const [mainId, setMainId] = useState("");
  const [subId, setSubId] = useState("");
  const [hidePurchased, setHidePurchased] = useState(false);
  const [showWishlistOnly, setShowWishlistOnly] = useState(false);
  const [saleFilter, setSaleFilter] = useState(false);
  const [compare, setCompare] = useState(false);
  const [rateText, setRateText] = useState("");

  // A different market or an ended sale can remove a filter from the page.
  const showSaleOnly = saleFilter && saleSummary !== null;
  const main = categories.find((category) => category.id === mainId);
  const selectedMain = main?.id ?? "";
  const subCategories = main?.subCategories ?? [];
  const selectedSub = subCategories.some((sub) => sub.id === subId) ? subId : "";

  const handleMainChange = (id: string) => {
    setMainId(id);
    setSubId("");
  };

  const countLineRef = useRef<HTMLParagraphElement>(null);

  const resetFilters = () => {
    setSearch("");
    handleMainChange("");
    setHidePurchased(false);
    setShowWishlistOnly(false);
    setSaleFilter(false);
    // The pressed button is about to unmount; the count line states the result. Not the search box: on phones that opens the keyboard.
    countLineRef.current?.focus();
  };

  const filtered = useMemo(() => {
    const query = quotes ? normalizeSearch(search) : search.toLowerCase();
    return items.filter((item) => {
      if (query) {
        const pair = quotes?.get(item.id);
        if (pair ? !matchesName(pair, query) : !item.name.toLowerCase().includes(query)) return false;
      }
      if (selectedMain && item.mainCategoryId !== selectedMain) {
        return false;
      }
      if (selectedSub && item.subCategoryId !== selectedSub) {
        return false;
      }
      if (hidePurchased && purchased.has(item.id)) {
        return false;
      }
      if (showWishlistOnly && !wishlist.has(item.id)) {
        return false;
      }
      if (showSaleOnly && !isOnSale(item)) {
        return false;
      }
      return true;
    });
  }, [items, quotes, search, selectedMain, selectedSub, hidePurchased, showWishlistOnly, showSaleOnly, purchased, wishlist]);

  return (
    <main className="shell flex flex-col gap-[18px] pt-6">
      <StoreSwitcher market={market} crawledAt={catalog.crawledAt} />
      <div className={quotes
        ? "grid grid-cols-3 items-center gap-1.5 sm:flex sm:flex-wrap sm:gap-3"
        : "flex flex-wrap items-center gap-3"}>
        <SearchBar value={search} onChange={setSearch} />
        <Switch
          label={text.hideOwned}
          checked={hidePurchased}
          onChange={setHidePurchased}
          tone="parchment"
        />
        <Switch
          label={text.wishlistOnly}
          checked={showWishlistOnly}
          onChange={setShowWishlistOnly}
          tone="gold"
        />
        {quotes && <Switch label={text.compare} checked={compare} onChange={setCompare} tone="gold" />}
      </div>

      {quotes && compare && (
        <ComparisonSummary quotes={quotes} wishlist={wishlist} rateText={rateText} onRateChange={setRateText} />
      )}

      {saleSummary && (
        <SaleBanner
          summary={saleSummary}
          snapshot={market.store === "global"}
          active={showSaleOnly}
          onToggle={() => setSaleFilter((on) => !on)}
        />
      )}

      <CategoryFilter
        language={market.store === "global" ? market.lang : undefined}
        mainCategories={categories}
        subCategories={subCategories}
        selectedMain={selectedMain}
        selectedSub={selectedSub}
        counts={categoryCounts}
        onMainChange={handleMainChange}
        onSubChange={setSubId}
      />

      {/* `normal`, as in the design mockup: Tailwind's 1.5 makes the line 27.5px tall, which puts the grid on a half pixel. */}
      <p ref={countLineRef} tabIndex={-1} className="flex items-baseline gap-2 text-[13px] leading-[normal] font-bold text-mist">
        <span>{text.showing}</span>
        <span className="font-display text-[26px] leading-none font-black text-parchment">
          {filtered.length.toLocaleString("en-US")}
        </span>
        <span>/ {items.length.toLocaleString("en-US")} {text.items}</span>
      </p>

      <ItemGrid
        items={filtered}
        compare={compare}
        rate={parseRate(rateText)}
        market={market}
        purchased={purchased}
        wishlist={wishlist}
        onToggle={onTogglePurchased}
        onToggleWishlist={onToggleWishlist}
        onReset={resetFilters}
      />
    </main>
  );
}
