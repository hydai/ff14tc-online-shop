import { API_BASE } from "./syncApi";
import { validAccountProfiles, validSharing, type AccountAction, type Sharing } from "./cloudAccount";
import { parseCode } from "./profileSchema";
import type { Profile } from "../types";

export class AccountError extends Error {
  constructor(public status: number) {
    super("Account request failed");
  }
}

export async function getSharing(id: string, signal: AbortSignal): Promise<Sharing> {
  if (parseCode("global", "G-" + id) !== id) throw new Error("Invalid Global ID");
  const res = await fetch(`${API_BASE}/global/shared/${id}`, { signal, cache: "no-store" });
  if (!res.ok) throw new AccountError(res.status);
  const view: unknown = await res.json();
  if (!validSharing(view)) throw new Error("Invalid sharing data");
  return view;
}

export async function manageAccount(input: AccountAction): Promise<Profile[]> {
  const res = await fetch(`${API_BASE}/global/accounts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });
  if (!res.ok) throw new AccountError(res.status);
  const { profiles } = await res.json();
  if (input.action === "dissolve" && Array.isArray(profiles) && !profiles.length) return [];
  if (!validAccountProfiles(profiles)) throw new Error("Invalid account profiles");
  return profiles;
}
