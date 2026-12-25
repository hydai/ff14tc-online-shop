"use client";

import type { SyncStatus } from "@/hooks/useSync";

export type StorageStatus = SyncStatus | "local" | "temporary";

// `offline` also means "no active character, so nothing is synced", hence 未同步.
const STATUS: Record<StorageStatus, { label: string; dot: string; text: string }> = {
  local: {
    label: "僅存本機",
    dot: "bg-dim",
    text: "text-mist",
  },
  temporary: {
    label: "僅暫存於本頁",
    dot: "bg-danger",
    text: "text-danger",
  },
  synced: {
    label: "已同步",
    dot: "bg-aether ring-[3px] ring-aether/20",
    text: "text-aether-text",
  },
  syncing: {
    label: "同步中…",
    dot: "bg-gold motion-safe:animate-pulse",
    text: "text-gold-light",
  },
  error: {
    label: "同步失敗",
    dot: "bg-danger",
    text: "text-danger",
  },
  offline: {
    label: "未同步",
    dot: "bg-dim",
    text: "text-dim",
  },
};

export default function SyncIndicator({ status }: { status: StorageStatus }) {
  const { label, dot, text } = STATUS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold ${text}`}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      {/* As wide as the longest label, so a status change cannot re-wrap the header. */}
      <span className="min-w-[4em]">{label}</span>
    </span>
  );
}
