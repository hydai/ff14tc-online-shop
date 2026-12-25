import { useEffect, useState } from "react";
import { getSharing } from "@/lib/cloudAccountApi";
import type { Sharing } from "@/lib/cloudAccount";
import type { ManagedAccount } from "./managedAccounts";

// The selected character's timestamp does not change when another member
// buys something. Refresh their shared view independently of profile writes.
export function useCloudSharing(id: string | undefined, accounts: ManagedAccount[] | null) {
  const [last, setLast] = useState<{ id: string; view?: Sharing; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!id) return;
    let linked = accounts?.some((account) => account.members.includes(id)) ?? false;
    let current: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      if (linked) timer = setTimeout(() => {
        if (document.visibilityState === "visible") load();
      }, 60_000);
    }
    function load() {
      if (!id) return;
      clearTimeout(timer);
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      getSharing(id, signal).then((view) => {
        if (signal.aborted) return;
        setLast({ id, view, failed: false });
        linked = view.linked;
        schedule();
      }).catch(() => {
        if (signal.aborted) return;
        setLast((old) => ({ id, view: old?.id === id ? old.view : undefined, failed: true }));
        schedule();
      });
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      current?.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", load);
    };
  }, [id, accounts, attempt]);

  return { ...(last?.id === id ? last : undefined), refresh };
}
