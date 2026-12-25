"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

// Both regions use the same product IDs. Keep this local list independent
// of TC characters, legacy keys and the profile sync API.
const KEY = "ffxiv-global-list-v1";
const empty = { purchased: new Set<string>(), wishlist: new Set<string>() };
type List = typeof empty;

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(KEY, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(KEY, notify);
  };
}

function read() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return undefined;
  }
}

function validIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string" && /^global:[1-9]\d*$/.test(id));
}

function decode(raw: string | null | undefined): List | null {
  if (raw === null) return empty;
  if (!raw) return null;
  try {
    const { purchased, wishlist } = JSON.parse(raw);
    if (validIds(purchased) && validIds(wishlist)) {
      return { purchased: new Set(purchased), wishlist: new Set(wishlist) };
    }
  } catch {
    // Leave an unreadable save untouched.
  }
  return null;
}

export function useGlobalList() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const saved = useMemo(() => decode(raw), [raw]);
  const [temporary, setTemporary] = useState<List | null>(null);
  const list = temporary ?? saved ?? empty;

  function toggle(field: keyof List, id: string) {
    const ids = new Set(list[field]);
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    const next = { ...list, [field]: ids };
    if (saved && !temporary) {
      try {
        localStorage.setItem(KEY, JSON.stringify({ purchased: [...next.purchased], wishlist: [...next.wishlist] }));
        // The browser only sends "storage" to other tabs.
        window.dispatchEvent(new Event(KEY));
        return;
      } catch {
        // A disabled or full store should still allow in-page tracking.
      }
    }
    setTemporary(next);
  }

  return { ...list, toggle, local: Boolean(saved && !temporary) };
}
