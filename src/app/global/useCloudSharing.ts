import { useEffect, useState } from "react";
import { getSharing } from "@/lib/cloudAccountApi";
import type { Sharing } from "@/lib/cloudAccount";
import type { ManagedAccount } from "./managedAccounts";

const refreshInterval = 60_000;
const requestTimeout = 15_000;

// Another device can link, unlink or make a purchase without changing this
// character's timestamp. Even an unlinked result needs a follow-up read.
export function useCloudSharing(id: string | undefined, accounts: ManagedAccount[] | null) {
  const [last, setLast] = useState<{ id: string; view?: Sharing; failed: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!id) return;
    let current: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function stop() {
      clearTimeout(timer);
      current?.abort();
      current = undefined;
    }
    const load = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return stop();
      // A mobile browser can emit visibilitychange and focus together.
      if (current) return;
      clearTimeout(timer);
      const request = new AbortController();
      current = request;
      timer = setTimeout(() => request.abort(), requestTimeout);
      try {
        const view = await getSharing(id, request.signal);
        if (current !== request) return;
        setLast((old) => {
          // The Worker sorts shared IDs. Skip rebuilding the catalog on an unchanged poll.
          const previous = old?.id === id && !old.failed ? old.view : undefined;
          if (previous && previous.linked === view.linked && previous.purchased.length === view.purchased.length &&
              previous.purchased.every((item, index) => item === view.purchased[index])) return old;
          return { id, view, failed: false };
        });
      } catch {
        if (current !== request) return;
        setLast((old) => ({ id, view: old?.id === id ? old.view : undefined, failed: true }));
      } finally {
        if (current === request) {
          current = undefined;
          clearTimeout(timer);
          timer = setTimeout(load, refreshInterval);
        }
      }
    };
    void load();
    document.addEventListener("visibilitychange", load);
    window.addEventListener("focus", load);
    window.addEventListener("online", load);
    window.addEventListener("offline", stop);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", load);
      window.removeEventListener("focus", load);
      window.removeEventListener("online", load);
      window.removeEventListener("offline", stop);
    };
  }, [id, accounts, attempt]);

  return { ...(last?.id === id ? last : undefined), enabled: !!id, refresh };
}
