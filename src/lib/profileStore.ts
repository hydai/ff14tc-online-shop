import type { Profile, ProfileStore, Store } from "@/types";
import { emptyStore, migrateLists, newProfile, parseStore, storageKey } from "./profileStorage";
import { hasSyncIdentity, validItems, validLocalProfile } from "./profileSchema";
import * as syncApi from "./syncApi";

export type SyncStatus = "synced" | "syncing" | "error" | "offline" | "local" | "temporary";

const DEBOUNCE_MS = 2000;
const initial = { data: emptyStore(), status: "offline" as SyncStatus };

// Each storefront owns its snapshots, pending writes and active character.
// A currency change never changes the store.
export class ProfileController {
  private snapshot = initial;
  private listeners = new Set<() => void>();
  private pending = new Map<string, ReturnType<typeof setTimeout>>();
  private writing = new Set<string>();
  private storage?: Pick<Storage, "getItem" | "setItem">;
  private lastRaw?: string | null;
  private visit = 0;
  readonly key: string;

  constructor(readonly store: Store, private api: Pick<typeof syncApi, "getProfile" | "putProfile"> = syncApi) {
    this.key = storageKey(store);
  }

  getSnapshot = () => this.snapshot;
  getServerSnapshot = () => initial;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private get data() { return this.snapshot.data; }
  private find(id: string | null) { return this.data.profiles.find((p) => p.id === id); }
  get active() { return this.find(this.data.activeProfileId); }

  private publish(data: ProfileStore, status: SyncStatus) {
    const active = data.profiles.find((p) => p.id === data.activeProfileId);
    if (!this.storage) status = "temporary";
    else if (active && (data.localOnlyId === active.id || !hasSyncIdentity(active))) status = "local";
    this.snapshot = { data, status };
    for (const notify of this.listeners) notify();
  }

  private save(data: ProfileStore, status = this.snapshot.status) {
    try {
      if (this.storage) {
        const raw = JSON.stringify(data);
        this.storage.setItem(this.key, raw);
        this.lastRaw = raw;
      }
    } catch {
      this.storage = undefined;
    }
    this.publish(data, status);
  }

  // Re-read on mount or a storage event from another tab. A broken or blocked
  // save is never replaced by an empty one or uploaded to the profile API.
  load(storage?: Pick<Storage, "getItem" | "setItem">) {
    if (this.snapshot.status === "temporary") return;
    try {
      this.storage = storage ?? window.localStorage;
      const raw = this.storage.getItem(this.key);
      if (raw === this.lastRaw) return;
      if (raw === null && this.lastRaw === undefined) {
        this.save(migrateLists(this.store, this.storage), "offline");
        return;
      }
      const next = raw === null ? emptyStore() : parseStore(this.store, raw);
      this.lastRaw = raw;
      // The tab that made the latest edit owns its upload. Keep unrelated
      // characters' queued writes when only the active selection changes.
      for (const id of this.pending.keys()) {
        const updated = next.profiles.find((p) => p.id === id);
        if (JSON.stringify(updated) !== JSON.stringify(this.find(id))) this.cancel(id);
      }
      this.publish(next, "offline");
    } catch {
      this.storage = undefined;
      this.publish(this.data, "temporary");
    }
  }

  // A click may be replayed during hydration before the mount effect runs.
  // Storage events can also arrive after an input, timer or network response.
  private refresh() {
    if (this.storage || typeof window !== "undefined") this.load(this.storage);
  }

  private replace(profile: Profile, activate = false, status = this.snapshot.status) {
    const profiles = this.find(profile.id)
      ? this.data.profiles.map((p) => p.id === profile.id ? profile : p)
      : [...this.data.profiles, profile];
    this.save({ ...this.data, profiles, activeProfileId: activate ? profile.id : this.data.activeProfileId }, status);
  }

  private edit(profile: Profile, activate = false) {
    this.replace(profile, activate);
    this.schedule(profile.id);
  }

  toggle(field: "purchased" | "wishlist", id: string, defaultName = "光之戰士") {
    if (!validItems(this.store, [id])) return;
    const shown = this.data.activeProfileId;
    const wasChecked = this.active?.[field].includes(id) ?? false;
    this.refresh();
    if (shown !== this.data.activeProfileId) return;
    const profile = this.active ?? newProfile(this.store, defaultName);
    const items = new Set(profile[field]);
    // Another tab may have just made the exact change requested by this click.
    if (items.has(id) !== wasChecked) return;
    if (wasChecked) items.delete(id);
    else items.add(id);
    this.edit({ ...profile, [field]: [...items], updatedAt: Math.max(Date.now(), profile.updatedAt + 1) }, true);
  }

  createProfile(name: string) {
    this.refresh();
    this.edit(newProfile(this.store, name), true);
  }

  switchProfile(id: string) {
    this.refresh();
    if (!this.find(id) || this.data.activeProfileId === id) return;
    this.save({ ...this.data, activeProfileId: id }, "offline");
    void this.pull();
  }

  deleteProfile(id: string) {
    this.refresh();
    this.cancel(id);
    const profiles = this.data.profiles.filter((p) => p.id !== id);
    const next = { ...this.data, profiles };
    if (next.localOnlyId === id) delete next.localOnlyId;
    const changed = next.activeProfileId === id;
    if (changed) next.activeProfileId = profiles[0]?.id ?? null;
    this.save(next, changed ? "offline" : this.snapshot.status);
    if (changed) void this.pull();
  }

  renameProfile(id: string, name: string) {
    this.refresh();
    const profile = this.find(id);
    if (profile && profile.name !== name) {
      this.edit({ ...profile, name, updatedAt: Math.max(Date.now(), profile.updatedAt + 1) });
    }
  }

  importProfile(input: unknown, fromCloud = false) {
    if (!validLocalProfile(this.store, input) || (fromCloud && !hasSyncIdentity(input))) return false;
    this.refresh();
    const current = this.find(input.id);
    if (current && current.updatedAt >= input.updatedAt) {
      this.switchProfile(current.id);
      return true;
    }
    this.cancel(input.id);
    this.replace(input, true, fromCloud ? "synced" : "offline");
    // A JSON backup may be older than a save on another device.
    if (!fromCloud) void this.pull({ uploadIfNewer: true });
    return true;
  }

  enableSync() {
    const id = this.data.localOnlyId;
    this.refresh();
    if (!id || this.data.localOnlyId !== id || this.data.activeProfileId !== id || !this.storage) return;
    const next = { ...this.data };
    delete next.localOnlyId;
    this.save(next, "syncing");
    this.schedule(id);
  }

  private canSync(id: string) {
    const profile = this.find(id);
    return this.storage && profile && id !== this.data.localOnlyId && hasSyncIdentity(profile);
  }

  private statusFor(profile: Profile, status: SyncStatus) {
    if (this.active === profile) this.publish(this.data, status);
  }

  private cancel(id: string) {
    clearTimeout(this.pending.get(id));
    this.pending.delete(id);
  }

  private schedule(id: string) {
    if (!this.canSync(id)) return;
    if (this.active?.id === id) this.publish(this.data, "syncing");
    clearTimeout(this.pending.get(id));
    this.pending.set(id, setTimeout(() => void this.push(id), DEBOUNCE_MS));
  }

  // A route change can happen before the debounce expires. Send the captured
  // profile ID, even if the user has already switched characters.
  flush(keepalive = false) {
    for (const id of this.pending.keys()) void this.push(id, keepalive);
  }

  leave(keepalive = false) {
    this.visit++;
    this.flush(keepalive);
  }

  private async push(id: string, keepalive = false) {
    clearTimeout(this.pending.get(id));
    if (this.writing.has(id)) return;
    this.refresh();
    if (!this.pending.delete(id)) return;
    const profile = this.find(id);
    if (!profile || !this.canSync(id)) return;
    this.writing.add(id);
    try {
      const ok = await this.api.putProfile(this.store, profile, keepalive);
      this.statusFor(profile, ok ? "synced" : "error");
    } catch {
      this.statusFor(profile, "error");
    } finally {
      this.writing.delete(id);
      if (this.pending.has(id)) void this.push(id);
    }
  }

  async pull({ uploadIfNewer = false } = {}) {
    const visit = this.visit;
    const profile = this.active;
    if (!profile || !this.canSync(profile.id)) return;
    if (this.pending.has(profile.id) || this.writing.has(profile.id)) {
      this.statusFor(profile, "syncing");
      return;
    }
    this.statusFor(profile, "syncing");
    try {
      const remote = await this.api.getProfile(this.store, profile.id);
      if (visit !== this.visit) return;
      this.refresh();
      // A late response cannot resurrect a deleted character or replace a local edit.
      if (this.active !== profile || !this.storage) return;
      if (remote && remote.updatedAt > profile.updatedAt) {
        this.replace(remote, false, "synced");
      } else if (!remote || profile.updatedAt > remote.updatedAt) {
        // Opening the original TC site never uploaded an existing local save.
        // A missing record or stale read alone is insufficient reason to write.
        if (this.store === "global" || uploadIfNewer) this.schedule(profile.id);
        else this.statusFor(profile, "offline");
      } else {
        this.statusFor(profile, "synced");
      }
    } catch {
      if (visit === this.visit) this.statusFor(profile, "error");
    }
  }
}
