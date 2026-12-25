import { useState } from "react";
import type { useProfiles } from "@/hooks/useProfiles";
import { accountCodeLength, type AccountAction } from "@/lib/cloudAccount";
import { AccountError, manageAccount } from "@/lib/cloudAccountApi";
import { generateId } from "@/lib/idGen";
import { shareCode } from "@/lib/profileSchema";
import { accountGroupsKey, groupOf, parseGroups, removeMember } from "@/lib/accountGroups";
import { accountsKey, parseAccounts, rememberAccount } from "./managedAccounts";
import { useCloudSharing } from "./useCloudSharing";
import { useGroupStorage } from "./useGroupStorage";

type Feedback = "notFound" | "conflict" | "syncFirst" | "rateLimited" | "failed" | "saveFailed" | "storageFailed";
const globalCode = (id: string) => shareCode("global", id);

export function useCloudAccount({ controller, activeProfile: active, data, status }: ReturnType<typeof useProfiles>) {
  const local = useGroupStorage(accountGroupsKey, "groups", parseGroups);
  const saved = useGroupStorage(accountsKey, "accounts", parseAccounts);
  const accounts = saved.value;
  const managerOf = (id: string) => accounts?.find((a) => a.members.includes(id));
  const manager = active && managerOf(active.id);
  const localMembers = active && local.value && groupOf(local.value, active.id);
  const canSync = active && active.id !== data.localOnlyId && status !== "temporary";
  const [busy, setBusy] = useState(false);
  const sharing = useCloudSharing(canSync && !(busy && manager?.pending) ? active.id : undefined, accounts);
  const [error, setError] = useState<Feedback>();
  const [recovery, setRecovery] = useState<string>();

  function save(code: string, members: string[]) {
    const ok = saved.change((current) => rememberAccount(current, { code, members }), "merge");
    if (!ok) {
      setError("saveFailed");
      setRecovery(code);
    }
    return ok;
  }

  async function run(action: AccountAction) {
    if (busy || !accounts) return false;
    setBusy(true);
    setError(undefined);
    setRecovery(undefined);
    try {
      const remote = await manageAccount(action);
      const ids = remote.map((p) => p.id);
      const current = controller.getSnapshot().data;
      if (current.localOnlyId && ids.includes(current.localOnlyId)) {
        setError("syncFirst");
        return false;
      }
      // Only an explicit A- import may bring other characters onto this device.
      // Keep newer local records and avoid switching through existing profiles.
      if (action.action === "open") {
        const target = ids.find((id) => id === current.activeProfileId) ?? ids[0];
        for (const p of remote) {
          const existing = current.profiles.find((item) => item.id === p.id);
          if (!existing || existing.updatedAt < p.updatedAt) controller.importProfile(p, true);
        }
        controller.switchProfile(target);
      }
      local.change((groups) => ids.reduce((next, id) => removeMember(next, id), groups), "merge");
      return save(action.code, ids);
    } catch (err) {
      // A rejected creation made no cloud change. On a lost response keep
      // the pending code so the user can reopen the account after a reload.
      if (action.action === "create" && err instanceof AccountError && err.status < 500) {
        saved.change((current) => current.filter((a) => a.code !== action.code || !a.pending), "merge");
      }
      if (err instanceof AccountError && err.status === 404) setError("notFound");
      else if (err instanceof AccountError && err.status === 409) setError("conflict");
      else if (err instanceof AccountError && err.status === 422) setError("syncFirst");
      else if (err instanceof AccountError && err.status === 429) setError("rateLimited");
      else setError("failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const candidates = localMembers ?? (active ? [active.id] : []);
  const privateMember = candidates.some((id) => id === data.localOnlyId || !data.profiles.some((p) => p.id === id));
  function create() {
    if (!canSync || busy || privateMember || candidates.some(managerOf) || sharing.view?.linked) return;
    const code = "A-" + generateId(accountCodeLength);
    // Persist the only recovery credential before the first network write.
    if (!saved.change((current) => [...current, { code, members: [...candidates], pending: true }])) {
      setError("storageFailed");
      return;
    }
    void run({ action: "create", code, members: candidates.map(globalCode) });
  }

  function edit(action: "add" | "remove", id: string) {
    if (!manager || id === data.localOnlyId) return;
    void run({ action, code: manager.code, member: globalCode(id) });
  }

  return {
    local, localMembers, accounts, manager, managerOf, sharing, busy, error, recovery,
    create, edit, privateMember, run, forget: (code: string) => {
      setError(undefined);
      setRecovery(undefined);
      save(code, []);
    },
  };
}
