import { isAccountCode, maxMembers, validMembers, type Sharing } from "../../src/lib/cloudAccount";
import { parseCode, validProfile } from "../../src/lib/profileSchema";
import products from "./account-products.json";

const shareable = new Set(products);
const membershipKey = (id: string) => "global:membership:" + id;
const accountKey = (digest: string) => "global:account:" + digest;

// The bearer code is sent in the request body only. No profile, URL or KV
// record contains it, even when a browser imports all of the members.
async function accountDigest(code: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, "0")).join("");
}

async function readMembers(kv: KVNamespace, digest: string) {
  const raw = await kv.get(accountKey(digest));
  if (!raw) return null;
  const members: unknown = JSON.parse(raw);
  if (!validMembers(members)) throw new Error("Invalid stored membership");
  return members;
}

// An index alone grants no access. A failed multi-key write or a stale index
// must never let an account include a character linked to a different account.
export async function membership(kv: KVNamespace, id: string) {
  const digest = await kv.get(membershipKey(id));
  if (!digest) return null;
  const members = await readMembers(kv, digest);
  return members?.includes(id) ? { digest, members } : null;
}

async function confirmed(kv: KVNamespace, digest: string, members: string[]) {
  const links = await Promise.all(members.map((id) => kv.get(membershipKey(id))));
  return members.filter((_, i) => links[i] === digest);
}

async function readProfile(kv: KVNamespace, id: string) {
  const raw = await kv.get("global:profile:" + id);
  const profile: unknown = raw && JSON.parse(raw);
  if (!validProfile("global", profile) || profile.id !== id) return null;
  return profile;
}

export async function sharedItems(kv: KVNamespace, id: string): Promise<Sharing> {
  const group = await membership(kv, id);
  if (!group) return { linked: false, purchased: [] };
  const others = await confirmed(kv, group.digest, group.members.filter((other) => other !== id));
  const profiles = await Promise.all(others.map((other) => readProfile(kv, other)));
  const purchased = new Set<string>();
  for (const profile of profiles) {
    if (!profile) throw new Error("Missing linked profile");
    for (const item of profile.purchased) if (shareable.has(item)) purchased.add(item);
  }
  // No buyer identity, number of buyers, per-character grouping or wishlist.
  return { linked: true, purchased: [...purchased].sort() };
}

const invalid = { status: 400, body: { error: "Invalid account request" } };
const conflict = { status: 409, body: { error: "Membership conflict" } };
const missing = { status: 404, body: { error: "Account not found" } };

export async function manageAccount(kv: KVNamespace, input: unknown) {
  if (!input || typeof input !== "object") return invalid;
  const { code, action, members, member } = input as Record<string, unknown>;
  if (!isAccountCode(code)) return invalid;
  const digest = await accountDigest(code);
  const key = accountKey(digest);
  const existing = await readMembers(kv, digest);
  let next: string[];
  let joining: string[] = [];
  let leaving: string[] = [];

  if (action === "create") {
    if (existing) return conflict;
    if (!Array.isArray(members) || members.length > maxMembers) return invalid;
    const ids = members.map((value) => typeof value === "string" && parseCode("global", value));
    if (!validMembers(ids)) return invalid;
    joining = next = ids;
  } else {
    if (!existing) return missing;
    next = await confirmed(kv, digest, existing);
    // Allow retiring an inconsistent account, but only clear reverse indexes
    // that still point to it. Other changes must wait for both sides to agree.
    if (next.length !== existing.length && action !== "dissolve") return conflict;
    if (action === "dissolve") {
      leaving = next;
      next = [];
    } else if (action === "add" || action === "remove") {
      const id = typeof member === "string" && parseCode("global", member);
      if (!id) return invalid;
      if (action === "add") {
        if (next.includes(id) || next.length >= maxMembers) return conflict;
        joining = [id];
        next = [...next, id];
      } else {
        if (!next.includes(id) || next.length === 1) return conflict;
        leaving = [id];
        next = next.filter((other) => other !== id);
      }
    } else if (action !== "open") {
      return invalid;
    }
  }

  if ((await Promise.all(joining.map((id) => membership(kv, id)))).some(Boolean)) return conflict;
  const profiles = await Promise.all(next.map((id) => readProfile(kv, id)));
  if (profiles.some((p) => !p)) return { status: 422, body: { error: "Sync characters first" } };

  if (action !== "open") {
    // Activate new indexes by publishing the account last. Revoke access
    // before cleaning up removed indexes. Character records never change.
    await Promise.all(joining.map((id) => kv.put(membershipKey(id), digest)));
    if (next.length) await kv.put(key, JSON.stringify(next));
    else await kv.delete(key);
    await Promise.all(leaving.map((id) => kv.delete(membershipKey(id))));
  }
  return { status: 200, body: { profiles } };
}
