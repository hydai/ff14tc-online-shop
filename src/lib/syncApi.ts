import type { Profile, Store } from "@/types";
import { validProfile } from "./profileSchema";

export const API_BASE = process.env.NEXT_PUBLIC_SYNC_API_URL ?? "https://ffxiv-tc-profile-api.z54981220.workers.dev";

function endpoint(store: Store, id: string) {
  if (!/^[A-Za-z0-9]{8}$/.test(id)) throw new Error("Invalid profile ID");
  return `${API_BASE}${store === "global" ? "/global" : ""}/profiles/${id}`;
}

export async function getProfile(store: Store, id: string): Promise<Profile | null> {
  const res = await fetch(endpoint(store, id));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /profiles/${id} failed: ${res.status}`);
  const profile: unknown = await res.json();
  if (!validProfile(store, profile) || profile.id !== id) throw new Error("Invalid remote profile");
  return profile;
}

export async function putProfile(store: Store, profile: Profile, keepalive = false): Promise<boolean> {
  if (!validProfile(store, profile)) throw new Error("Invalid profile");
  const body = JSON.stringify(profile);
  const res = await fetch(endpoint(store, profile.id), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: keepalive && new Blob([body]).size <= 64 * 1024,
  });
  return res.ok;
}

export async function deleteProfile(store: Store, id: string): Promise<boolean> {
  const res = await fetch(endpoint(store, id), { method: "DELETE" });
  return res.ok;
}
