"use client";

import { useMemo } from "react";
import { ProfileView } from "@/components/ProfileStorefront";
import { useStoreLanguage } from "@/components/StoreLanguage";
import { useProfiles } from "@/hooks/useProfiles";
import { addMember, groupOf, removeMember, sharedPurchases } from "@/lib/accountGroups";
import type { GlobalCatalog } from "@/lib/items";
import { accountText } from "./accountText";
import CloudControls from "./CloudControls";
import { useCloudAccount } from "./useCloudAccount";

export default function GlobalProfiles({ catalog }: { catalog: GlobalCatalog }) {
  const profiles = useProfiles("global");
  const { activeProfile: active, data, status } = profiles;
  const { text, language } = useStoreLanguage();
  const t = accountText[language];
  const cloud = useCloudAccount(profiles);
  const { local: { value: groups, change, failed }, localMembers: members, manager, sharing } = cloud;
  const view = sharing.view;
  const linked = view?.linked ?? (!!manager && !manager.pending);
  const sharedBy = useMemo(() => {
    if (!linked) return sharedPurchases(catalog.items, data.profiles, groups ?? [], active);
    const inherited = new Set(view?.purchased);
    const own = new Set(active?.purchased);
    const sources = new Map<string, string>();
    for (const item of catalog.items) {
      if (item.delivery === "account" && inherited.has(item.id) && !own.has(item.id)) {
        sources.set(item.id, t.source);
      }
    }
    return sources;
  }, [active, catalog.items, data.profiles, groups, linked, t, view]);
  const remove = (id: string) => change((current) => removeMember(current, id));

  return (
    <ProfileView catalog={catalog} profiles={profiles} sharedBy={sharedBy}
      onRemove={(id) => change((current) => removeMember(current, id), "merge")}>
      {status !== "temporary" && (
        <details className="shrink-0 border-y border-gold/20">
          <summary className="cursor-pointer py-3 text-sm font-bold text-parchment">
            {text.group}
            <span className="ml-2 text-xs text-gold">{linked ? t.cloud : members ? text.memberCount(members.length) : text.ungrouped}</span>
          </summary>
          {active && !linked && !manager && groups && (
            <div className="flex flex-col gap-2 pb-3 text-sm">
              <p className="font-bold wrap-anywhere">{text.groupWith(active.name)}</p>
              <p className="text-xs leading-relaxed text-mist">{text.groupNote}</p>
              {data.profiles.length < 2 && <p className="text-mist">{text.needCharacter}</p>}
              {data.profiles.map((profile) => {
                if (profile.id === active.id) return null;
                const checked = members?.includes(profile.id) ?? false;
                const unavailable = !checked && (!!groupOf(groups, profile.id) || !!cloud.managerOf(profile.id));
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
          <CloudControls profiles={profiles} cloud={cloud} />
        </details>
      )}
      {(!groups || failed) && <p className="text-sm text-danger" role="alert">{groups ? text.groupFailed : text.groupError}</p>}
    </ProfileView>
  );
}
