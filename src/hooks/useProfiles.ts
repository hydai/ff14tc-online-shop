"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { ProfileController } from "@/lib/profileStore";
import type { Store } from "@/types";

const controllers = {
  tc: new ProfileController("tc"),
  global: new ProfileController("global"),
};

export function useProfiles(store: Store) {
  const controller = controllers[store];
  const { data, status } = useSyncExternalStore(
    controller.subscribe, controller.getSnapshot, controller.getServerSnapshot,
  );

  useEffect(() => {
    controller.load();
    const pull = () => void controller.pull();
    const initialPull = setTimeout(pull, 0);
    const reload = (event: StorageEvent) => {
      if (event.key === controller.key || event.key === null) controller.load();
    };
    window.addEventListener("storage", reload);
    window.addEventListener("focus", pull);
    return () => {
      clearTimeout(initialPull);
      window.removeEventListener("storage", reload);
      window.removeEventListener("focus", pull);
      controller.flush();
    };
  }, [controller]);

  const activeProfile = data.profiles.find((profile) => profile.id === data.activeProfileId);
  const purchased = useMemo(() => new Set(activeProfile?.purchased), [activeProfile]);
  const wishlist = useMemo(() => new Set(activeProfile?.wishlist), [activeProfile]);
  return { controller, data, activeProfile, purchased, wishlist, status };
}
