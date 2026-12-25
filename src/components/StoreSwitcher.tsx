"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { Store } from "@/types";
import type { Region } from "@/lib/regionalPrices";
import type { Language } from "@/lib/storeText";
import { useStoreLanguage } from "./StoreLanguage";
import { CheckIcon, ChevronIcon } from "./icons";

interface StoreMenu {
  open: boolean;
  setOpen: (open: boolean) => void;
  selectStore: (store: Store) => void;
}

const StoreMenuContext = createContext<StoreMenu | null>(null);

// Only the open state survives a store switch. Character forms and pending
// imports belong to the original store's ProfileManager.
export function StoreMenuProvider({ selectStore, children }: Pick<StoreMenu, "selectStore"> & { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <StoreMenuContext value={{ open, setOpen, selectStore }}>{children}</StoreMenuContext>;
}

export function useStoreMenu() {
  const menu = useContext(StoreMenuContext);
  if (!menu) throw new Error("The character menu needs a StoreMenuProvider");
  return menu;
}

interface SettingProps<T extends string> {
  id: string;
  label: string;
  value: T;
  onChange: (value: T) => void;
  children: ReactNode;
}

function Setting<T extends string>({ id, label, value, onChange, children }: SettingProps<T>) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-xs font-bold text-mist">
      {label}
      <span className="relative">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value as T)}
          className="h-11 w-full cursor-pointer appearance-none border border-gold/30 bg-night px-3 pr-8 text-sm font-bold text-parchment hover:border-gold">
          {children}
        </select>
        <ChevronIcon className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 text-gold" />
      </span>
    </label>
  );
}

export const languageOptions = (
  <>
    <option value="zh-TW" lang="zh-TW">繁體中文</option>
    <option value="ja" lang="ja">日本語</option>
    <option value="en" lang="en">English</option>
  </>
);

export default function StoreSwitcher({ store }: { store: Store }) {
  const { selectStore } = useStoreMenu();
  const { text, language, settings } = useStoreLanguage();

  return (
    <div className="flex flex-col gap-3 border-b border-gold/20 pb-4">
      <div role="group" aria-label={text.selector} className="grid grid-cols-2 gap-1 border border-gold/25 bg-night p-1">
        {(["tc", "global"] as const).map((option) => {
          const active = store === option;
          return (
            <button key={option} type="button" aria-pressed={active} autoFocus={active}
              onClick={() => { if (!active) selectStore(option); }}
              className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 text-sm font-black ${
                active ? "bg-gold text-gold-ink" : "text-mist hover:bg-panel-hover hover:text-parchment"
              }`}>
              {active && <CheckIcon className="size-4" />}
              {text[option]}
            </button>
          );
        })}
      </div>
      {settings && (
        <>
          <Setting<Region> id="store-region" label={text.region} value={settings.region} onChange={settings.changeRegion}>
            <option value="jp">{text.jp} · JPY</option>
            <option value="us">{text.us} · USD</option>
          </Setting>
          <div className="grid grid-cols-2 gap-3">
            <Setting<Language> id="ui-language" label={text.language} value={language} onChange={settings.changeLanguage}>
              {languageOptions}
            </Setting>
            <Setting<Language> id="product-language" label={text.productLanguage} value={settings.productLanguage}
              onChange={settings.changeProductLanguage}>
              {languageOptions}
            </Setting>
          </div>
        </>
      )}
    </div>
  );
}
