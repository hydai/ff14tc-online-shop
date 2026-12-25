"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import ProfileStorefront from "@/components/ProfileStorefront";
import { createComparison } from "@/components/PriceComparison";
import { StoreLanguageContext } from "@/components/StoreLanguage";
import { indexQuotes, localizeCatalog, type GlobalCatalogs } from "@/lib/regionalPrices";
import { zhTW, type Language } from "@/lib/storeText";
import data from "../../../data/global.json";
import { en } from "./en";
import { ja } from "./ja";

const catalogs = data as GlobalCatalogs;
const texts = { "zh-TW": zhTW, en, ja };
const key = "ffxiv-global-language";

function subscribeRegion(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function subscribeLanguage(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(key, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(key, notify);
  };
}

function savedLanguage(): Language {
  try {
    const value = localStorage.getItem(key);
    if (value === "ja" || value === "en") return value;
  } catch {
    // Language selection still works for this visit.
  }
  return "zh-TW";
}

export default function GlobalStorefront({ traditionalNames }: { traditionalNames: Record<string, string> }) {
  const comparison = useMemo(() => createComparison(indexQuotes(catalogs, traditionalNames)), [traditionalNames]);
  const region = useSyncExternalStore(
    subscribeRegion,
    () => window.location.hash === "#us" ? "us" : "jp",
    () => "jp" as const,
  );
  const stored = useSyncExternalStore(subscribeLanguage, savedLanguage, () => "zh-TW" as const);
  const [temporary, setTemporary] = useState<Language>();
  const language = temporary ?? stored;
  const text = texts[language];
  const catalog = useMemo(() => localizeCatalog(catalogs, comparison.quotes, region, language), [comparison, region, language]);

  useEffect(() => {
    document.title = text.title;
  }, [text]);

  function changeLanguage(next: Language) {
    try {
      localStorage.setItem(key, next);
      setTemporary(undefined);
      window.dispatchEvent(new Event(key));
    } catch {
      setTemporary(next);
    }
  }

  return (
    <StoreLanguageContext value={{ text, language, changeLanguage, comparison }}>
      <div lang={language}>
        <ProfileStorefront catalog={catalog} />
      </div>
    </StoreLanguageContext>
  );
}
