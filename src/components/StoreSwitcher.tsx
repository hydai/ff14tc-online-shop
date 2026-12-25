import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { GlobalMarket } from "@/types";
import type { Language } from "@/lib/storeText";
import { useStoreLanguage } from "./StoreLanguage";
import { ChevronIcon } from "./icons";

const options = [
  { label: "tc", currency: "crystal", unit: "TC", path: "/" },
  { label: "jp", currency: "JPY", unit: "JPY", path: "#jp" },
  { label: "us", currency: "USD", unit: "USD", path: "#us" },
] as const;

// Use the existing TC header label so the search bar and product grid stay put.
// Only mount the links after an explicit request to change stores.
export function TaiwanStoreMenu() {
  const { text } = useStoreLanguage();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: Event) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [open]);

  return (
    <div ref={menu} className="sm:relative" onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? "tc-store-menu" : undefined}
        aria-label={`FFXIV TC · ${text.selector}`}
        onClick={() => setOpen(!open)}
        className="-my-3 -mr-3 flex cursor-pointer items-center gap-0.5 py-3 font-display text-[15px] font-extrabold tracking-[0.12em] text-mist hover:text-gold"
      >
        FFXIV TC
        <ChevronIcon className={`size-2.5 text-gold ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <nav id="tc-store-menu" aria-label={text.selector}
          className="absolute inset-x-[clamp(16px,3vw,40px)] top-full z-50 mt-3 border-2 border-gold/22 bg-panel p-2 shadow-panel sm:inset-x-auto sm:left-0 sm:w-52">
          {options.map(({ label, currency, unit, path }) => {
            const title = <>{text[label]}<span className="font-display text-base">{unit}</span></>;
            const style = "flex min-h-11 items-center justify-between px-3 text-sm font-bold";
            return currency === "crystal"
              ? <button key={label} type="button" aria-current="page"
                  className={`${style} w-full cursor-pointer bg-gold text-gold-ink`}
                  onClick={() => { setOpen(false); trigger.current?.focus(); }}>{title}</button>
              : <Link key={label} href={`/global/${path}`} prefetch={false}
                  className={`${style} hover:bg-panel-hover hover:text-gold`}>{title}</Link>;
          })}
        </nav>
      )}
    </div>
  );
}

export default function StoreSwitcher({ market, crawledAt }: { market: GlobalMarket; crawledAt: string }) {
  const { language, text, changeLanguage } = useStoreLanguage();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label={text.selector} className="flex w-full gap-1.5 sm:w-auto">
        {options.map(({ label, currency, unit, path }) => {
          const props = {
            "aria-current": market.currency === currency ? "page" as const : undefined,
            className: `inline-flex min-h-11 flex-auto flex-col items-center justify-center gap-x-2 border-2 px-1 py-1 text-[13px] font-black whitespace-nowrap hover:border-gold sm:flex-row sm:px-4 sm:text-sm ${
              market.currency === currency
                ? "border-gold bg-gold text-gold-ink"
                : "border-gold/30 bg-panel"
            }`,
          };
          const title = <>{text[label]}<span className="font-display text-base leading-none">{unit}</span></>;
          // Keep the current filters and profile mounted across Global regions.
          if (currency !== "crystal") {
            return <a key={currency} href={path} {...props}>{title}</a>;
          }
          return <Link key={currency} href={path} prefetch={false} {...props}>{title}</Link>;
        })}
      </nav>
      {changeLanguage && (
        <label className="inline-flex items-center gap-2 text-sm font-bold text-mist max-sm:order-last">
          <span className="max-sm:sr-only">{text.language}</span>
          <select
            className="h-11 cursor-pointer border-2 border-gold/30 bg-panel px-2 text-parchment hover:border-gold"
            value={language}
            onChange={(event) => changeLanguage(event.target.value as Language)}
          >
            <option value="zh-TW" lang="zh-TW">繁體中文</option>
            <option value="ja" lang="ja">日本語</option>
            <option value="en" lang="en">English</option>
          </select>
        </label>
      )}
      <p className="text-xs text-mist max-sm:flex-1 sm:text-[13px]">
        <time dateTime={crawledAt}>
          {new Date(crawledAt).toLocaleDateString(language, { timeZone: "Asia/Taipei" })}
        </time>
        {" "}{text.date}
      </p>
    </div>
  );
}
