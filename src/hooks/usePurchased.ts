"use client";

import { useSyncExternalStore } from "react";
import {
  subscribe,
  getPurchasedSnapshot,
  togglePurchased,
} from "@/lib/profileStore";

const EMPTY_SET: Set<string> = new Set();

function getServerSnapshot(): Set<string> {
  return EMPTY_SET;
}

export function usePurchased() {
  const purchased = useSyncExternalStore(subscribe, getPurchasedSnapshot, getServerSnapshot);

  return { purchased, toggle: togglePurchased };
}
