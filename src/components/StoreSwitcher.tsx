import Link from "next/link";
import type { Market } from "@/types";
import type { Language } from "@/lib/storeText";
import { useStoreLanguage } from "./StoreLanguage";

const options = [
  { label: "tc", currency: "crystal", unit: "TC", path: "/" },
  { label: "jp", currency: "JPY", unit: "JPY", path: "#jp" },
  { label: "us", currency: "USD", unit: "USD", path: "#us" },
] as const;

export default function StoreSwitcher({ market, crawledAt }: { market: Market; crawledAt: string }) {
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
          if (market.store === "global" && currency !== "crystal") {
            return <a key={currency} href={path} {...props}>{title}</a>;
          }
          const href = currency === "crystal" ? "/" : `/global/${path}`;
          return <Link key={currency} href={href} prefetch={false} {...props}>{title}</Link>;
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
      {market.store === "global" && (
        <p className="text-xs text-mist max-sm:flex-1 sm:text-[13px]">
          <time dateTime={crawledAt}>
            {new Date(crawledAt).toLocaleDateString(language, { timeZone: "Asia/Taipei" })}
          </time>
          {" "}{text.date}
        </p>
      )}
    </div>
  );
}
