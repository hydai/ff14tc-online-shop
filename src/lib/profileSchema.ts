import type { Profile, Store } from "../types";

// Shared by imports, local storage and the Worker. Old TC backups have no tag.
const ID = /^[A-Za-z0-9]{8}$/;

export function shareCode(store: Store, id: string) {
  return store === "global" ? `G-${id}` : id;
}

export function parseCode(store: Store, input: string): string | null {
  const code = input.trim();
  const id = store === "global" && code.startsWith("G-") ? code.slice(2) : code;
  return ID.test(id) && shareCode(store, id) === code ? id : null;
}

export function validItems(store: Store, value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) =>
    typeof id === "string" && (store === "global" ? /^global:[1-9]\d*$/.test(id) : !id.startsWith("global:"))
  );
}

export function validProfile(store: Store, value: unknown): value is Profile {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Profile>;
  return (p.store === store || (store === "tc" && p.store === undefined)) &&
    typeof p.id === "string" && ID.test(p.id) &&
    typeof p.name === "string" && p.name.length > 0 && p.name.length <= 50 &&
    validItems(store, p.purchased) && validItems(store, p.wishlist) &&
    typeof p.updatedAt === "number" && Number.isFinite(p.updatedAt);
}
