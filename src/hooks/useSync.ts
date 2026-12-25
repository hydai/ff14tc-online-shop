"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { getProfile, putProfile } from "@/lib/syncApi";
import {
  subscribe,
  getActiveProfileData,
  mergeFromRemote,
} from "@/lib/profileStore";

export type SyncStatus = "synced" | "syncing" | "error" | "offline";

const DEBOUNCE_MS = 2000;

export function useSync() {
  const [status, setStatus] = useState<SyncStatus>("offline");
  const lastPushedAtRef = useRef<number>(0);

  const pull = useCallback(async () => {
    const profile = getActiveProfileData();
    if (!profile) return;

    setStatus("syncing");
    try {
      const remote = await getProfile(profile.id);
      if (remote && remote.updatedAt > profile.updatedAt) {
        mergeFromRemote(remote);
      }
      setStatus("synced");
    } catch {
      setStatus("error");
    }
  }, []);

  const push = useCallback(async () => {
    const profile = getActiveProfileData();
    if (!profile) return;

    setStatus("syncing");
    try {
      const ok = await putProfile(profile);
      if (ok) {
        lastPushedAtRef.current = profile.updatedAt;
        setStatus("synced");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }, []);

  // Push on store change (debounced)
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribe(() => {
      const profile = getActiveProfileData();
      if (!profile) return;
      // Only push if the profile has been updated since last push
      if (profile.updatedAt <= lastPushedAtRef.current) return;

      clearTimeout(pending);
      pending = setTimeout(() => {
        pending = undefined;
        void push();
      }, DEBOUNCE_MS);
    });

    return () => {
      unsubscribe();
      // A client-side switch to Global unmounts this page during the debounce.
      if (pending !== undefined) {
        clearTimeout(pending);
        void push();
      }
    };
  }, [push]);

  // Pull on mount + window focus. The first pull starts from a timer, not
  // the effect body: pull() sets "syncing" straight away, and a setState in
  // the effect body would re-render before the browser paints.
  useEffect(() => {
    const initialPull = setTimeout(pull, 0);

    function handleFocus() {
      pull();
    }

    window.addEventListener("focus", handleFocus);
    return () => {
      clearTimeout(initialPull);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pull]);

  return { syncStatus: status, pull, push };
}
