import Link from "next/link";
import type { Market } from "@/types";

const options = [
  { label: "繁中服", currency: "crystal", unit: "TC", path: "/" },
  { label: "國際服・日區", currency: "JPY", unit: "JPY", path: "#jp" },
  { label: "國際服・美區", currency: "USD", unit: "USD", path: "#us" },
] as const;

export default function StoreSwitcher({ market, crawledAt }: { market: Market; crawledAt: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="商城版本" className="flex w-full gap-1.5 sm:w-auto">
        {options.map(({ label, currency, unit, path }) => {
          const props = {
            "aria-current": market.currency === currency ? "page" as const : undefined,
            className: `inline-flex min-h-11 flex-auto flex-col items-center justify-center gap-x-2 border-2 px-1 py-1 text-[13px] font-black whitespace-nowrap hover:border-gold sm:flex-row sm:px-4 sm:text-sm ${
              market.currency === currency
                ? "border-gold bg-gold text-gold-ink"
                : "border-gold/30 bg-panel"
            }`,
          };
          const title = <>{label}<span className="font-display text-base leading-none">{unit}</span></>;
          // Keep the current filters and profile mounted across Global regions.
          if (market.store === "global" && currency !== "crystal") {
            return <a key={currency} href={path} {...props}>{title}</a>;
          }
          const href = currency === "crystal" ? "/" : `/global/${path}`;
          return <Link key={currency} href={href} prefetch={false} {...props}>{title}</Link>;
        })}
      </nav>
      {market.store === "global" && (
        <p className="text-sm text-mist">
          <time dateTime={crawledAt}>
            {new Date(crawledAt).toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" })}
          </time>
          {" "}更新，價格與優惠以官網為準。
        </p>
      )}
    </div>
  );
}
