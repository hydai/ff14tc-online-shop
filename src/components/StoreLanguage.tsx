"use client";

import { createContext, useContext } from "react";
import type { createComparison } from "./PriceComparison";
import { zhTW, type Language, type StoreText } from "@/lib/storeText";

interface StoreLanguage {
  language: Language;
  text: StoreText;
  changeLanguage?: (language: Language) => void;
  comparison?: ReturnType<typeof createComparison>;
}

// The TC route uses the default. Only the Global route imports the other
// dictionaries, regional catalogs and price comparison components.
export const StoreLanguageContext = createContext<StoreLanguage>({ language: "zh-TW", text: zhTW });
export const useStoreLanguage = () => useContext(StoreLanguageContext);
