import { isAccountCode, validMembers } from "@/lib/cloudAccount";

export const accountsKey = "ffxiv-global-cloud-accounts";

export interface ManagedAccount {
  code: string;
  members: string[];
  pending?: true;
}

export function parseAccounts(raw: string | null): ManagedAccount[] {
  if (raw === null) return [];
  const data = JSON.parse(raw);
  if (data?.version !== 1 || !Array.isArray(data.accounts)) throw new Error("Invalid accounts");
  const seen = new Set<string>();
  for (const account of data.accounts) {
    if (!isAccountCode(account?.code) || !validMembers(account.members) ||
        (account.pending !== undefined && account.pending !== true)) throw new Error("Invalid account");
    for (const key of [account.code, ...account.members]) {
      if (seen.has(key)) throw new Error("Duplicate account or character");
      seen.add(key);
    }
  }
  return data.accounts;
}

// Only an explicit account import or change stores an admin code. A G- read
// can never create a management entry. Empty members means forget this code.
export function rememberAccount(accounts: ManagedAccount[], entry: ManagedAccount) {
  const { code, members } = entry;
  const next = accounts.filter((a) => a.code !== code)
    .map((a) => ({ ...a, members: a.members.filter((id) => !members.includes(id)) }))
    .filter((a) => a.members.length);
  if (members.length) next.push(entry);
  return next;
}
