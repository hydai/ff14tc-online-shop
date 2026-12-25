"use client";

import { useEffect, useMemo, useState } from "react";
import GlobalProfiles from "./GlobalProfiles";
import { createComparison } from "@/components/PriceComparison";
import { StoreLanguageContext } from "@/components/StoreLanguage";
import { indexQuotes, localizeCatalog, regionalLanguage, type GlobalCatalogs, type Region } from "@/lib/regionalPrices";
import { zhTW, type Language } from "@/lib/storeText";
import { readPreference, remember, uiKey } from "@/lib/storePreferences";
import data from "../../../data/global.json";
import tc from "../../../data/items.json";
import mapping from "../../../data/product-mapping.json";
import { en } from "./en";
import { ja } from "./ja";

const catalogs = data as GlobalCatalogs;
const texts = { "zh-TW": zhTW, en, ja };
const links: Readonly<Record<string, string>> = mapping;
const traditionalNames: Record<string, string> = {};
for (const { id, name } of tc.items) {
  const globalId = links[id];
  if (globalId) traditionalNames[globalId] = name;
}
const comparison = createComparison(indexQuotes(catalogs, traditionalNames));

const regionKey = "ffxiv-global-region";
const productKey = "ffxiv-global-product-language";

function savedLanguage(key: string): Language | null {
  const value = readPreference(key);
  return value === "ja" || value === "en" || value === "zh-TW" ? value : null;
}

function savedInterfaceLanguage() {
  return savedLanguage(uiKey) ?? savedLanguage("ffxiv-global-language");
}

export default function GlobalStorefront({ firstLanguage }: { firstLanguage: Language }) {
  const [region, setRegion] = useState<Region>(() => readPreference(regionKey) === "us" ? "us" : "jp");
  const [language, setLanguage] = useState(() => savedInterfaceLanguage() ?? firstLanguage);
  const [preferredNames, setPreferredNames] = useState(() => savedLanguage(productKey));
  // Only an explicit product language choice overrides the pricing region.
  const productLanguage = preferredNames ?? regionalLanguage[region];
  const text = texts[language];
  const catalog = useMemo(() => localizeCatalog(catalogs, comparison.quotes, region, language, productLanguage),
    [region, language, productLanguage]);

  useEffect(() => {
    function onStorage({ key }: StorageEvent) {
      if (key === null || key === uiKey) setLanguage(savedInterfaceLanguage() ?? "zh-TW");
      if (key === null || key === productKey) setPreferredNames(savedLanguage(productKey));
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = text.title;
    return () => { document.title = previousTitle; };
  }, [text]);

  return (
    <StoreLanguageContext value={{ text, language, comparison, settings: {
      region, productLanguage,
      changeRegion(next) { setRegion(next); remember(regionKey, next); },
      changeLanguage(next) { setLanguage(next); remember(uiKey, next); },
      changeProductLanguage(next) { setPreferredNames(next); remember(productKey, next); },
    } }}>
      <div lang={language} className="min-h-screen">
        <GlobalProfiles catalog={catalog} />
        <footer className="shell pt-14 pb-11 text-xs leading-[1.8] text-dim">
          <p>FINAL FANTASY XIV © SQUARE ENIX</p>
        </footer>
      </div>
    </StoreLanguageContext>
  );
}
