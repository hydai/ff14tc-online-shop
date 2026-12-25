import type { Profile, ProfileStore, Store } from "@/types";
import { generateId } from "./idGen";
import { validItems, validLocalProfile } from "./profileSchema";

export const storageKey = (store: Store) => `ffxiv-${store}-profiles`;

export function emptyStore(): ProfileStore {
  return { version: 1, activeProfileId: null, profiles: [] };
}

export function newProfile(store: Store, name: string): Profile {
  return {
    id: generateId(), name, purchased: [], wishlist: [], updatedAt: Date.now(),
    ...(store === "global" && { store }),
  };
}

export function parseStore(store: Store, raw: string): ProfileStore {
  const data: ProfileStore = JSON.parse(raw);
  if (data?.version !== 1 || !Array.isArray(data.profiles) ||
      !data.profiles.every((profile) => validLocalProfile(store, profile))) {
    throw new Error("Invalid profile data");
  }
  const ids = new Set(data.profiles.map((p) => p.id));
  if (ids.size !== data.profiles.length ||
      (data.activeProfileId !== null && !ids.has(data.activeProfileId)) ||
      (data.localOnlyId !== undefined && (store !== "global" || !ids.has(data.localOnlyId)))) {
    throw new Error("Invalid profile index");
  }
  return data;
}

// Only migrate when there is no profile store yet. Keep all original keys intact.
export function migrateLists(store: Store, storage: Pick<Storage, "getItem">): ProfileStore {
  const { purchased, wishlist } = store === "tc"
    ? {
        purchased: JSON.parse(storage.getItem("ffxiv-tc-purchased") ?? "[]"),
        wishlist: JSON.parse(storage.getItem("ffxiv-tc-wishlist") ?? "[]"),
      }
    : JSON.parse(storage.getItem("ffxiv-global-list-v1") ?? '{"purchased":[],"wishlist":[]}');
  if (!validItems(store, purchased) || !validItems(store, wishlist)) throw new Error("Invalid legacy list");
  if (!purchased.length && !wishlist.length) return emptyStore();
  const profile = { ...newProfile(store, "我的角色"), purchased, wishlist };
  return {
    version: 1,
    profiles: [profile],
    activeProfileId: profile.id,
    ...(store === "global" && { localOnlyId: profile.id }),
  };
}
