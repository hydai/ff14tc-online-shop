import type { GlobalItem, Profile } from "../types";

export const accountGroupsKey = "ffxiv-global-account-groups";
export type AccountGroups = readonly (readonly string[])[];

// Only local Global character IDs belong here. A singleton has no shared state.
export function parseGroups(raw: string | null): AccountGroups {
  if (raw === null) return [];
  const data = JSON.parse(raw);
  if (data?.version !== 1 || !Array.isArray(data.groups)) throw new Error("Invalid account groups");
  const seen = new Set<string>();
  for (const members of data.groups) {
    if (!Array.isArray(members) || members.length < 2) throw new Error("Invalid account group");
    for (const id of members) {
      if (typeof id !== "string" || !/^[A-Za-z0-9]{8}$/.test(id) || seen.has(id)) {
        throw new Error("Invalid or duplicate group member");
      }
      seen.add(id);
    }
  }
  return data.groups;
}

export function groupOf(groups: AccountGroups, id: string) {
  return groups.find((members) => members.includes(id));
}

export function addMember(groups: AccountGroups, active: string, id: string): AccountGroups {
  // Never silently move someone from a different service account.
  if (id === active || groupOf(groups, id)) return groups;
  const current = groupOf(groups, active);
  if (!current) return [...groups, [active, id]];
  return groups.map((members) => members === current ? [...members, id] : members);
}

export function removeMember(groups: AccountGroups, id: string): AccountGroups {
  if (!groupOf(groups, id)) return groups;
  return groups.map((members) => members.filter((member) => member !== id))
    .filter((members) => members.length > 1);
}

// Only inherit account-wide items listed in the current market. An explicit
// purchase takes precedence so its original character can always edit it.
export function sharedPurchases(
  items: readonly GlobalItem[],
  profiles: readonly Profile[],
  groups: AccountGroups,
  active: Profile | undefined,
): ReadonlyMap<string, string> {
  const sources = new Map<string, string>();
  if (active?.store !== "global") return sources;
  const members = groupOf(groups, active.id);
  if (!members) return sources;
  const own = new Set(active.purchased);
  const shareable = new Set<string>(items.filter((item) => item.delivery === "account").map((item) => item.id));
  for (const profile of profiles) {
    if (profile.store !== "global" || profile.id === active.id || !members.includes(profile.id)) continue;
    for (const id of profile.purchased) {
      if (shareable.has(id) && !own.has(id) && !sources.has(id)) sources.set(id, profile.name);
    }
  }
  return sources;
}
