export const HUD_SEGMENTS = 24;

export function getHudProgress(
  purchased: number,
  total: number,
): { percentText: string; filledSegments: number } {
  // Purchased IDs can outlive their catalogue entry, so `purchased` may exceed `total`.
  const ratio = total > 0 ? Math.min(Math.max(purchased / total, 0), 1) : 0;
  return {
    percentText: (ratio * 100).toFixed(1),
    filledSegments: Math.round(ratio * HUD_SEGMENTS),
  };
}

export function getAvatarLetter(name: string): string {
  return Array.from(name.trim())[0] ?? "";
}

// An imported profile can have a blank name. Only the display falls back; the stored name stays as it is.
export function getDisplayName(name: string): string {
  return name.trim() ? name : "未命名角色";
}
