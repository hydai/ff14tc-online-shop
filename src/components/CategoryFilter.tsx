"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { Category } from "@/lib/items";
import { subCountKey, type CategoryCounts } from "@/lib/catalogStats";

interface CategoryFilterProps {
  language?: string;
  mainCategories: Category[];
  subCategories: Category[];
  selectedMain: string;
  selectedSub: string;
  counts: CategoryCounts;
  onMainChange: (id: string) => void;
  onSubChange: (id: string) => void;
}

interface TabProps {
  language?: string;
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}

function MainTab({ language, label, count, active, onClick }: TabProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      // Keyboard focus on a tab that only partly shows in the scrolling row (below 640px) scrolls it fully into view. A press must not: the tab would slide from under the pointer and the click would be lost. Nor must the focus a window refocus re-fires, which has no relatedTarget: it would scroll the page back to the tab.
      onFocus={(e) => {
        if (e.relatedTarget && e.currentTarget.matches(":focus-visible")) {
          e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }}
      className={`h-12 shrink-0 -skew-x-12 cursor-pointer border-2 px-3 text-[15px] font-black hover:border-gold ${
        active
          ? "border-gold bg-gold text-gold-ink shadow-offset"
          : "border-gold/22 bg-panel text-parchment"
      }`}
    >
      <span className="inline-flex skew-x-12 items-center gap-1.5">
        <span lang={language}>{label}</span>
        <span className="font-display text-[17px] font-extrabold opacity-78">
          {count.toLocaleString("en-US")}
        </span>
      </span>
    </button>
  );
}

function SubTab({ language, label, count, active, onClick }: TabProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-11 cursor-pointer items-center gap-2 border-2 px-3.5 text-sm font-bold hover:border-gold ${
        active
          ? "border-parchment bg-parchment text-night"
          : "border-gold/22 bg-transparent text-parchment"
      }`}
    >
      <span lang={language}>{label}</span>
      <span className="font-display text-base font-extrabold opacity-75">
        {count.toLocaleString("en-US")}
      </span>
    </button>
  );
}

export default function CategoryFilter({
  language,
  mainCategories,
  subCategories,
  selectedMain,
  selectedSub,
  counts,
  onMainChange,
  onSubChange,
}: CategoryFilterProps) {
  const { text } = useStoreLanguage();
  return (
    <nav aria-label={text.categories} className="flex flex-col gap-1.5">
      {/*
        One line that scrolls sideways below 640px. From there up it wraps instead: the scrollbar is hidden, so a mouse could not reach the tabs that overflow.
        The padding (4px 8px 10px 6px) and the 10px line gap keep each tab's 4px offset shadow clear of the row's edge and of the next line.
        A scrolling row clips at its padding box, so below 640px the padding is made wide enough for the focus ring (5px, and 11px at the sides because the tab is skewed). The negative margins give that extra back, so the tabs sit where the plain padding puts them. The scroll padding leaves the same room when a tab is scrolled into view.
      */}
      <div className="flex gap-x-1.5 overflow-x-auto scrollbar-none -mt-0.5 -mr-1 -ml-1.5 scroll-px-3 pt-1.5 pr-3 pb-2.5 pl-3 sm:m-0 sm:flex-wrap sm:gap-y-2.5 sm:overflow-x-visible sm:pt-1 sm:pr-2 sm:pl-1.5">
        <MainTab
          label={text.all}
          count={counts.total}
          active={selectedMain === ""}
          onClick={() => onMainChange("")}
        />
        {mainCategories.map((cat) => (
          <MainTab
            key={cat.id}
            language={cat.language ?? language}
            label={cat.name}
            count={counts.byMain[cat.id] ?? 0}
            active={selectedMain === cat.id}
            onClick={() => onMainChange(cat.id)}
          />
        ))}
      </div>
      {selectedMain && subCategories.length > 0 && (
        <div className="flex flex-wrap gap-2 px-1.5">
          <SubTab
            label={text.allSub}
            count={counts.byMain[selectedMain] ?? 0}
            active={selectedSub === ""}
            onClick={() => onSubChange("")}
          />
          {subCategories.map((sub) => (
            <SubTab
              key={sub.id}
              language={sub.language ?? language}
              label={sub.name}
              count={counts.bySub[subCountKey(selectedMain, sub.id)] ?? 0}
              active={selectedSub === sub.id}
              onClick={() => onSubChange(sub.id)}
            />
          ))}
        </div>
      )}
    </nav>
  );
}
