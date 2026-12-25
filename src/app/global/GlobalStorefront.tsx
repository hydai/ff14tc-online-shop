"use client";

import { useSyncExternalStore } from "react";
import ProfileStorefront from "@/components/ProfileStorefront";
import type { GlobalCatalog } from "@/lib/items";
import data from "../../../data/global.json";

const catalogs = data as Record<"jp" | "us", GlobalCatalog>;

function subscribeRegion(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

export default function GlobalStorefront() {
  const region = useSyncExternalStore(
    subscribeRegion,
    () => window.location.hash === "#us" ? "us" : "jp",
    () => "jp" as const,
  );
  return <ProfileStorefront catalog={catalogs[region]} />;
}
