"use client";

import { createContext, useContext } from "react";
import type { createComparison } from "./PriceComparison";
import type { Region } from "@/lib/regionalPrices";
import { zhTW, type Language, type StoreText } from "@/lib/storeText";

interface StoreLanguage {
  language: Language;
  text: StoreText;
  settings?: {
    region: Region;
    productLanguage: Language;
    changeRegion: (region: Region) => void;
    changeLanguage: (language: Language) => void;
    changeProductLanguage: (language: Language) => void;
  };
  comparison?: ReturnType<typeof createComparison>;
}

// TC uses the default. Only the lazy Global storefront imports the other
// dictionaries, regional catalogs and price comparison components.
export const StoreLanguageContext = createContext<StoreLanguage>({ language: "zh-TW", text: zhTW });
export const useStoreLanguage = () => useContext(StoreLanguageContext);
