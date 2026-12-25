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
      {/* px-0.5 puts back the 2px side padding Chrome gives a bare input and Tailwind's reset strips. It also doubles the room between the focus ring and the first glyph, from 2px to 4px. */}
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
