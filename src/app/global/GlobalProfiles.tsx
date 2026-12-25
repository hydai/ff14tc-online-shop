"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ProfileView } from "@/components/ProfileStorefront";
import { useStoreLanguage } from "@/components/StoreLanguage";
import { useProfiles } from "@/hooks/useProfiles";
import {
  accountGroupsKey, addMember, groupOf, parseGroups, removeMember, sharedPurchases,
  type AccountGroups,
} from "@/lib/accountGroups";
import type { GlobalCatalog } from "@/lib/items";

function readGroups() {
  try {
    return localStorage.getItem(accountGroupsKey);
  } catch {
    return undefined;
  }
}

function subscribe(notify: () => void) {
  function reload(event: StorageEvent) {
    if (event.key === accountGroupsKey || event.key === null) notify();
  }
  window.addEventListener("storage", reload);
  window.addEventListener(accountGroupsKey, notify);
  return () => {
    window.removeEventListener("storage", reload);
    window.removeEventListener(accountGroupsKey, notify);
  };
}

function useAccountGroups() {
  const raw = useSyncExternalStore(subscribe, readGroups, () => null);
  const [failed, setFailed] = useState(false);
  const groups = useMemo(() => {
    try {
      return raw === undefined ? null : parseGroups(raw);
    } catch {
      return null;
    }
  }, [raw]);

  function change(edit: (current: AccountGroups) => AccountGroups, reason: "edit" | "profileRemoved" = "edit") {
    if (!groups) return;
    try {
      // A delayed storage event can leave a checkbox showing a different group.
      // Removing a deleted character is safe even if its membership has changed.
      const latest = localStorage.getItem(accountGroupsKey);
      if (latest !== raw && reason === "edit") throw new Error("Group membership changed");
      const current = latest === raw ? groups : parseGroups(latest);
      const next = edit(current);
      if (next !== current) {
        if (next.length) localStorage.setItem(accountGroupsKey, JSON.stringify({ version: 1, groups: next }));
        else localStorage.removeItem(accountGroupsKey);
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
    window.dispatchEvent(new Event(accountGroupsKey));
  }

  return { groups, change, failed };
}

export default function GlobalProfiles({ catalog }: { catalog: GlobalCatalog }) {
  const profiles = useProfiles("global");
  const { activeProfile: active, data, status } = profiles;
  const { text } = useStoreLanguage();
  const { groups, change, failed } = useAccountGroups();
  const sharedBy = useMemo(() => sharedPurchases(catalog.items, data.profiles, groups ?? [], active),
    [catalog.items, data.profiles, groups, active]);
  const members = groups && active && groupOf(groups, active.id);
  const remove = (id: string) => change((current) => removeMember(current, id));

  return (
    <ProfileView catalog={catalog} profiles={profiles} sharedBy={sharedBy}
      onRemove={(id) => change((current) => removeMember(current, id), "profileRemoved")}>
      {active && status !== "temporary" && (
        <details className="shrink-0 border-y border-gold/20">
          <summary className="cursor-pointer py-3 text-sm font-bold text-parchment">
            {text.group}
            <span className="ml-2 text-xs text-gold">{members ? text.memberCount(members.length) : text.ungrouped}</span>
          </summary>
          {groups && (
            <div className="flex flex-col gap-2 pb-3 text-sm">
              <p className="font-bold wrap-anywhere">{text.groupWith(active.name)}</p>
              <p className="text-xs leading-relaxed text-mist">{text.groupNote}</p>
              {data.profiles.length < 2 && <p className="text-mist">{text.needCharacter}</p>}
              {data.profiles.map((profile) => {
                if (profile.id === active.id) return null;
                const checked = members?.includes(profile.id) ?? false;
                const unavailable = !checked && !!groupOf(groups, profile.id);
                return (
                  <label key={profile.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2 bg-night px-2 has-disabled:cursor-default has-disabled:text-dim">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-gold"
                      checked={checked}
                      disabled={unavailable}
                      onChange={(event) => {
                        if (event.target.checked) change((current) => addMember(current, active.id, profile.id));
                        else remove(profile.id);
                      }}
                    />
                    <span className="min-w-0 flex-1 wrap-anywhere">{profile.name}</span>
                    {unavailable && <span className="max-w-1/2 text-xs">{text.otherGroup}</span>}
                  </label>
                );
              })}
              {members && (
                <div className="flex flex-wrap gap-2">
                  {members.length > 2 && (
                    <button type="button" className="min-h-11 flex-1 cursor-pointer border border-gold/30 px-2"
                      onClick={() => remove(active.id)}>{text.leaveGroup}</button>
                  )}
                  <button type="button" className="min-h-11 flex-1 cursor-pointer border border-gold/30 px-2"
                    onClick={() => change((current) => current.filter((group) => !group.includes(active.id)))}>
                    {text.dissolve}
                  </button>
                </div>
              )}
            </div>
          )}
        </details>
      )}
      {(!groups || failed) && <p className="text-sm text-danger" role="alert">{groups ? text.groupFailed : text.groupError}</p>}
    </ProfileView>
  );
}
