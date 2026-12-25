"use client";

import { useSyncExternalStore } from "react";
import {
  subscribe,
  getWishlistSnapshot,
  toggleWishlist,
} from "@/lib/profileStore";

const EMPTY_SET: Set<string> = new Set();

function getServerSnapshot(): Set<string> {
  return EMPTY_SET;
}

export function useWishlist() {
  const wishlist = useSyncExternalStore(subscribe, getWishlistSnapshot, getServerSnapshot);

  return { wishlist, toggle: toggleWishlist };
}
