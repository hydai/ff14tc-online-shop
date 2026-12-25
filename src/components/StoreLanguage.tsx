"use client";

import { createContext, useContext } from "react";
import type { QuoteIndex } from "@/lib/regionalPrices";
import { zhTW, type Language, type StoreText } from "@/lib/storeText";

interface StoreLanguage {
  language: Language;
  text: StoreText;
  changeLanguage?: (language: Language) => void;
  quotes?: QuoteIndex;
}

// The TC route uses the default. Only the Global route imports the other
// dictionaries and the two regional catalogs.
export const StoreLanguageContext = createContext<StoreLanguage>({ language: "zh-TW", text: zhTW });
export const useStoreLanguage = () => useContext(StoreLanguageContext);
