"use client";

import { useStoreLanguage } from "./StoreLanguage";
import { SearchIcon } from "./icons";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export default function SearchBar({ value, onChange }: SearchBarProps) {
  const { text, comparison } = useStoreLanguage();
  return (
    <label className="col-span-full flex h-[52px] flex-[1_1_320px] items-center gap-3 border-2 border-gold/22 bg-panel px-4 hover:border-gold">
      <SearchIcon className="size-[18px] text-gold" />
      {/* px-0.5 is the 2px side padding Chrome gives a bare input, as in the design mockup. It also keeps the focus ring off the first glyph. */}
      <input
        type="text"
        aria-label={text.search}
        placeholder={`${comparison ? text.globalSearch : text.search}…`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 bg-transparent px-0.5 text-base font-bold text-parchment"
      />
    </label>
  );
}
