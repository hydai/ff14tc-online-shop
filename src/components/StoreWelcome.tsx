"use client";

import { useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/storeText";
import type { Store } from "@/types";
import { ChevronIcon, CrystalIcon } from "./icons";
import { languageOptions } from "./StoreSwitcher";
import { welcomeJa } from "./StoreWelcome.ja";

// Keep the full Global translation dictionaries out of the Taiwan bundle.
const welcome = {
  "zh-TW": {
    title: "商城清單", language: "語言", question: "你在哪個伺服器遊玩？",
    tc: "繁中服", tcDetail: "水晶商城", global: "國際服", globalDetail: "日區 JPY · 美區 USD",
    remember: "我們會記住你的選擇。",
    switchStore: <>隨時可從右上角的<strong>角色選單</strong>切換。</>,
  },
  ja: welcomeJa,
  en: {
    title: "Store Checklist", language: "Language", question: "Which version do you play?",
    tc: "Taiwan", tcDetail: "Traditional Chinese", global: "Global", globalDetail: "Japan (JPY) · US (USD)",
    remember: "We'll remember your choice. ",
    switchStore: <>Switch anytime in the <strong>character menu</strong>.</>,
  },
};

function browserLanguage(): Language {
  for (const locale of navigator.languages) {
    const code = locale.split("-")[0];
    if (code === "zh") return "zh-TW";
    if (code === "ja" || code === "en") return code;
  }
  return "zh-TW";
}

function StoreEmblem({ store }: { store: Store }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinejoin="round" className="size-12 shrink-0 sm:size-15">
      {store === "tc" ? (
        <>
          <path d="M32 4 51 24 32 60 13 24Z" fill="currentColor" fillOpacity=".12" />
          <path d="M32 4 24 24 32 60 40 24ZM13 24H51" />
          <path d="M32 4 13 24H24ZM32 60V24H40Z" fill="currentColor" stroke="none" />
        </>
      ) : (
        <>
          <circle cx="32" cy="32" r="23" fill="currentColor" fillOpacity=".12" />
          <ellipse cx="32" cy="32" rx="11" ry="23" />
          <path d="M9 32H55M13 19Q32 27 51 19M13 45Q32 37 51 45" />
        </>
      )}
      <path d="m53 4 1.8 5.2L60 11l-5.2 1.8L53 18l-1.8-5.2L46 11l5.2-1.8ZM10 42l1.4 4.6L16 48l-4.6 1.4L10 54l-1.4-4.6L4 48l4.6-1.4Z"
        fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function StoreWelcome({ onChoose }: { onChoose: (store: Store, language: Language) => void }) {
  const [language, setLanguage] = useState(browserLanguage);
  const text = welcome[language];
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Start on the question so pressing Enter doesn't pick a store by default.
    dialog.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} lang={language} aria-labelledby="welcome-title" aria-describedby="welcome-hint"
      onCancel={(event) => event.preventDefault()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100%-2rem))] max-w-none overflow-y-auto overscroll-contain border border-gold/50 border-t-[3px] border-t-gold bg-panel px-5 pt-4 pb-7 text-center text-parchment shadow-panel outline-none backdrop:bg-night-deep/75 backdrop:backdrop-blur-sm sm:px-9 sm:pt-5 sm:pb-9 [@media(max-height:450px)]:py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-bold text-gold">
          <CrystalIcon variant="price" />
          <span className="font-display text-base tracking-widest">FFXIV</span>
          <span className="max-[360px]:hidden">{text.title}</span>
        </span>
        <label className="relative flex items-center text-[13px] font-bold text-silver">
          <svg aria-hidden="true" className="pointer-events-none absolute left-2 size-4" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="1.7">
            <circle cx="12" cy="12" r="10" /><ellipse cx="12" cy="12" rx="4.5" ry="10" /><path d="M2 12H22" />
          </svg>
          <select aria-label={text.language} value={language} onChange={(event) => setLanguage(event.target.value as Language)}
            className="h-10 cursor-pointer appearance-none border border-gold/25 bg-night pr-6 pl-8 hover:border-gold">
            {languageOptions}
          </select>
          <ChevronIcon className="pointer-events-none absolute right-2 size-3 text-gold" />
        </label>
      </div>
      <h1 id="welcome-title" className="mt-5 text-[clamp(18px,5.5vw,28px)] font-black text-balance [@media(max-height:450px)]:mt-1">{text.question}</h1>
      <div className="my-6 grid gap-3 sm:my-7 sm:grid-cols-2 sm:gap-4 [@media(max-height:450px)]:my-3">
        {(["tc", "global"] as const).map((store) => (
          <button key={store} type="button" onClick={() => onChoose(store, language)}
            aria-labelledby={`welcome-${store}`} aria-describedby={`welcome-${store}-detail`}
            className={`group flex cursor-pointer items-center gap-4 border bg-night p-4 text-left transition-colors hover:bg-panel-hover focus-visible:bg-panel-hover max-[360px]:gap-2 max-[360px]:px-2.5 sm:flex-col sm:gap-3 sm:p-6 sm:text-center [@media(max-height:450px)]:py-3 ${
              store === "tc" ? "border-gold/50 text-gold hover:border-gold" : "border-aether/50 text-aether hover:border-aether"
            }`}>
            <StoreEmblem store={store} />
            <span>
              <span id={`welcome-${store}`} className="block text-xl font-black text-parchment group-hover:text-inherit sm:text-2xl">
                {text[store]}
              </span>
              <span id={`welcome-${store}-detail`} className="mt-1 block text-[13px] font-bold text-balance text-mist max-[360px]:text-xs sm:text-sm">
                {store === "tc" ? text.tcDetail : text.globalDetail}
              </span>
            </span>
            <ChevronIcon className="ml-auto size-4 -rotate-90 sm:hidden" />
          </button>
        ))}
      </div>
      <p id="welcome-hint" className="text-sm leading-relaxed text-balance text-mist [&_strong]:whitespace-nowrap [&_strong]:text-parchment">
        {text.remember}<br className="sm:hidden" />{text.switchStore}
      </p>
    </dialog>
  );
}
