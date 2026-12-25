import type { Store } from "@/types";
import { storageKey } from "./profileStorage";

export const storeKey = "ffxiv-store";
export const uiKey = "ffxiv-global-ui-language";

export function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The selection still works for this visit without persistent storage.
  }
}

export function initialStore(): Store | null {
  if (typeof window === "undefined") return null;
  const saved = readPreference(storeKey);
  if (saved === "tc" || saved === "global") return saved;

  // Old browsers have no explicit choice. Check only for the presence of
  // local data, giving Taiwan priority if both storefronts were used.
  const has = (key: string) => readPreference(key) !== null;
  if (has(storageKey("tc")) || has("ffxiv-tc-purchased") || has("ffxiv-tc-wishlist")) return "tc";
  if (has(storageKey("global")) || has("ffxiv-global-list-v1")) return "global";
  return null;
}
