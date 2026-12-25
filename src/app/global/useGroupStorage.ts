import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

// Keep local grouping and management credentials in separate versioned keys.
export function useGroupStorage<T extends readonly unknown[]>(
  key: string, field: string, parse: (raw: string | null) => T,
) {
  const subscribe = useCallback((notify: () => void) => {
    function reload(event: StorageEvent) {
      if (event.key === key || event.key === null) notify();
    }
    window.addEventListener("storage", reload);
    window.addEventListener(key, notify);
    return () => {
      window.removeEventListener("storage", reload);
      window.removeEventListener(key, notify);
    };
  }, [key]);
  const raw = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return undefined;
    }
  }, () => null);
  const [failed, setFailed] = useState(false);
  const value = useMemo(() => {
    try {
      return raw === undefined ? null : parse(raw);
    } catch {
      return null;
    }
  }, [raw, parse]);

  function change(edit: (current: T) => T, mode: "edit" | "merge" = "edit") {
    if (!value) return false;
    try {
      // Checkboxes must still refer to the group the user saw. An explicit
      // cloud result or a local deletion can be merged with the latest data.
      const latest = localStorage.getItem(key);
      if (latest !== raw && mode === "edit") throw new Error("Group membership changed");
      const current = latest === raw ? value : parse(latest);
      const next = edit(current);
      if (next !== current) {
        if (next.length) localStorage.setItem(key, JSON.stringify({ version: 1, [field]: next }));
        else localStorage.removeItem(key);
      }
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      window.dispatchEvent(new Event(key));
    }
  }

  return { value, change, failed };
}
