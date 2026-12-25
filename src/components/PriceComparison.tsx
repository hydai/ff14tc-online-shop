"use client";

import { startTransition, useMemo } from "react";
import {
  approximateYen, matchesName, normalizeSearch, parseRate, wishlistPrices,
  type QuoteIndex, type Quotes,
} from "@/lib/regionalPrices";
import { formatAmount, getPriceBadgeLabel } from "@/lib/priceUtils";
import type { Market } from "@/types";
import { ExternalLinkIcon } from "./icons";
import { useStoreLanguage } from "./StoreLanguage";

const markets = [
  { key: "jp", currency: "JPY", lang: "ja-jp" },
  { key: "us", currency: "USD", lang: "en-us" },
] as const;

// The Global storefront supplies these capabilities. Taiwan doesn't need to load
// the regional price index, currency calculator or multilingual search code.
export function createComparison(quotes: QuoteIndex) {
  return {
    quotes, ComparisonSummary, RegionalPrices, parseRate,
    nameFilter(search: string) {
      const query = normalizeSearch(search);
      return (id: string) => !query || matchesName(quotes.get(id) ?? {}, query);
    },
  };
}

interface SummaryProps {
  quotes: QuoteIndex;
  wishlist: ReadonlySet<string>;
  rateText: string;
  onRateChange: (value: string) => void;
}

export function ComparisonSummary({ quotes, wishlist, rateText, onRateChange }: SummaryProps) {
  const { text } = useStoreLanguage();
  const totals = useMemo(() => wishlistPrices(quotes, wishlist), [quotes, wishlist]);
  const rate = parseRate(rateText);
  const invalid = Boolean(rateText.trim()) && rate === null;

  return (
    <section aria-label={text.total} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-l-4 border-aether bg-panel px-4 py-3">
      <h2 className="text-sm font-black">{text.total}</h2>
      {markets.map(({ key, currency }) => {
        const { amount, count } = totals[key];
        const missing = totals.requested - count;
        return (
          <div key={key}>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-sm font-bold text-mist">{currency}</span>
              <b className="font-display text-2xl text-gold">
                {missing && !count ? "—" : formatAmount(amount, currency)}
              </b>
              {currency === "USD" && rate && count > 0 && (
                <span className="text-sm text-aether-text">≈ {formatAmount(approximateYen(amount, rate), "JPY")} JPY</span>
              )}
            </p>
            {missing > 0 && <p className="text-xs text-mist">{text.missing(missing)}</p>}
          </div>
        );
      })}
      <label className="flex items-center gap-2 text-sm font-bold sm:ml-auto">
        1 USD =
        <input
          type="text"
          inputMode="decimal"
          aria-label={text.rate}
          aria-invalid={invalid}
          aria-describedby={invalid ? "invalid-rate" : undefined}
          placeholder={text.optional}
          defaultValue={rateText}
          onChange={(event) => {
            const input = event.currentTarget.value;
            startTransition(() => onRateChange(input));
          }}
          className="h-11 w-28 border-2 border-gold/30 bg-night px-2 text-base text-parchment hover:border-gold aria-invalid:border-danger"
        />
        JPY
      </label>
      {invalid && <p id="invalid-rate" role="alert" className="w-full text-sm text-danger">{text.invalidRate}</p>}
      <p className="w-full text-xs leading-relaxed text-mist">{text.note}</p>
    </section>
  );
}

interface RegionalPricesProps {
  pair: Quotes;
  currency: Market["currency"];
  rate: number | null;
}

export function RegionalPrices({ pair, currency: selected, rate }: RegionalPricesProps) {
  const { text, settings } = useStoreLanguage();
  return (
    <div className="mt-auto divide-y divide-gold/20">
      {settings?.productLanguage === "zh-TW" && pair.zhTW && (
        <h3 lang="zh-TW" className="pb-2 text-[15px] font-black wrap-anywhere">{pair.zhTW}</h3>
      )}
      {markets.map(({ key, currency, lang }) => {
        const quote = pair[key];
        const badge = quote && getPriceBadgeLabel(quote);
        return (
          <div key={key} className="py-2 last:pb-0">
            <div className="flex items-center justify-between gap-2">
              <b className={`text-xs ${selected === currency ? "text-gold" : "text-mist"}`}>{text[key]}</b>
              {badge && <span className="bg-aether px-1.5 text-xs font-black text-aether-ink">{badge}</span>}
            </div>
            {quote ? (
              <>
                <h3 lang={lang} className="mt-1 text-sm leading-snug font-bold wrap-anywhere">{quote.name}</h3>
                <div className="flex min-h-11 items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <b className="font-display text-2xl">{formatAmount(quote.price, currency)}</b>
                    <span className="text-xs font-bold text-mist">{currency}</span>
                    {quote.regularPrice !== quote.price && (
                      <s className="font-display text-lg text-dim">
                        <span className="sr-only">{text.regular} </span>{formatAmount(quote.regularPrice, currency)}
                      </s>
                    )}
                  </div>
                  <a
                    href={quote.detailUrl}
                    title={`${text[key]} · ${text.buy(quote.name)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="-mr-2 grid size-11 shrink-0 place-items-center hover:text-gold"
                  >
                    <ExternalLinkIcon className="size-5" />
                  </a>
                </div>
                {currency === "USD" && rate && (
                  <p className="text-sm text-aether-text">≈ {formatAmount(approximateYen(quote.price, rate), "JPY")} JPY</p>
                )}
              </>
            ) : (
              <p className="flex min-h-11 items-center text-sm text-dim">{text.unavailable}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
