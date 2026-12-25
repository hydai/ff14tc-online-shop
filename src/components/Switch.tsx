"use client";

import { useStoreLanguage } from "./StoreLanguage";

interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  tone: "parchment" | "gold";
}

// Written out in full so Tailwind can see each class.
const TRACK_ON = {
  parchment: "border-parchment bg-parchment",
  gold: "border-gold bg-gold",
} as const;

export default function Switch({ label, checked, onChange, tone }: SwitchProps) {
  const { comparison } = useStoreLanguage();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`inline-flex h-[52px] cursor-pointer items-center gap-2.5 border-2 border-gold/22 bg-panel px-4 text-sm font-bold text-parchment hover:border-gold ${
        comparison ? "max-sm:h-16 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-0.5 max-sm:text-xs" : ""
      }`}
    >
      {/* The visible label is the accessible name, so the track stays out of the tree. */}
      <span
        aria-hidden="true"
        className={`relative h-[22px] w-10 shrink-0 rounded-full border-2 ${
          checked ? TRACK_ON[tone] : "border-parchment/30 bg-night"
        }`}
      >
        <span
          className={`absolute top-0.5 size-3.5 rounded-full ${
            checked ? "left-5 bg-night" : "left-0.5 bg-dim"
          }`}
        />
      </span>
      {label}
    </button>
  );
}
