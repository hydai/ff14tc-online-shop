"use client";

import { useStoreLanguage } from "./StoreLanguage";
import type { SyncStatus } from "@/lib/profileStore";

// `offline` also means "no active character, so nothing is synced", hence 未同步.
const STATUS: Record<SyncStatus, { dot: string; color: string }> = {
  local: {
    dot: "bg-dim",
    color: "text-mist",
  },
  temporary: {
    dot: "bg-danger",
    color: "text-danger",
  },
  synced: {
    dot: "bg-aether ring-[3px] ring-aether/20",
    color: "text-aether-text",
  },
  syncing: {
    dot: "bg-gold motion-safe:animate-pulse",
    color: "text-gold-light",
  },
  error: {
    dot: "bg-danger",
    color: "text-danger",
  },
  offline: {
    dot: "bg-dim",
    color: "text-dim",
  },
};

export default function SyncIndicator({ status }: { status: SyncStatus }) {
  const { text } = useStoreLanguage();
  const { dot, color } = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold ${color}`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      {/* As wide as the longest label, so a status change cannot re-wrap the header. */}
      <span className="min-w-[4em]">{text.status[status]}</span>
    </span>
  );
}
