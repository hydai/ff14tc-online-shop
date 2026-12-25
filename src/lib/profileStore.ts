import type { Profile, ProfileStore, Store } from "@/types";
import { emptyStore, migrateLists, newProfile, parseStore, storageKey } from "./profileStorage";
import { validItems, validProfile } from "./profileSchema";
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
    if (!this.storage) status = "temporary";
    else if (data.localOnlyId === data.activeProfileId) status = "local";
    this.snapshot = { data, status };
    for (const notify of this.listeners) notify();
  }

  private save(data: ProfileStore, status = this.snapshot.status) {
    try {
      this.storage?.setItem(this.key, JSON.stringify(data));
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
      if (raw === null) {
        this.save(migrateLists(this.store, this.storage), "offline");
      } else if (raw !== JSON.stringify(this.data)) {
        const next = parseStore(this.store, raw);
        // The tab that made the latest edit owns its upload. Keep unrelated
        // characters' queued writes when only the active selection changes.
        for (const id of this.pending.keys()) {
          const updated = next.profiles.find((p) => p.id === id);
          if (JSON.stringify(updated) !== JSON.stringify(this.find(id))) this.cancel(id);
        }
        this.publish(next, "offline");
      }
    } catch {
      this.storage = undefined;
      this.publish(this.data, "temporary");
    }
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
    const profile = this.active ?? newProfile(this.store, defaultName);
    const items = new Set(profile[field]);
    if (items.has(id)) items.delete(id);
    else items.add(id);
    this.edit({ ...profile, [field]: [...items], updatedAt: Math.max(Date.now(), profile.updatedAt + 1) }, true);
  }

  createProfile(name: string) {
    this.edit(newProfile(this.store, name), true);
  }

  switchProfile(id: string) {
    if (!this.find(id) || this.data.activeProfileId === id) return;
    this.save({ ...this.data, activeProfileId: id }, "offline");
    void this.pull();
  }

  deleteProfile(id: string) {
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
    const profile = this.find(id);
    if (profile && profile.name !== name) {
      this.edit({ ...profile, name, updatedAt: Math.max(Date.now(), profile.updatedAt + 1) });
    }
  }

  importProfile(input: unknown, fromCloud = false) {
    if (!validProfile(this.store, input)) return false;
    const current = this.find(input.id);
    if (current && current.updatedAt >= input.updatedAt) {
      this.switchProfile(current.id);
      return true;
    }
    this.cancel(input.id);
    this.replace(input, true, fromCloud ? "synced" : "offline");
    // A JSON backup may be older than a save on another device.
    if (!fromCloud) void this.pull();
    return true;
  }

  enableSync() {
    const id = this.data.localOnlyId;
    if (!id || this.data.activeProfileId !== id || !this.storage) return;
    const next = { ...this.data };
    delete next.localOnlyId;
    this.save(next, "syncing");
    this.schedule(id);
  }

  private canSync(id: string) {
    return this.storage && id !== this.data.localOnlyId;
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
  flush() {
    for (const id of this.pending.keys()) void this.push(id);
  }

  private async push(id: string) {
    clearTimeout(this.pending.get(id));
    if (this.writing.has(id)) return;
    this.pending.delete(id);
    const profile = this.find(id);
    if (!profile || !this.canSync(id)) return;
    this.writing.add(id);
    try {
      const ok = await this.api.putProfile(this.store, profile);
      this.statusFor(profile, ok ? "synced" : "error");
    } catch {
      this.statusFor(profile, "error");
    } finally {
      this.writing.delete(id);
      if (this.pending.has(id)) void this.push(id);
    }
  }

  async pull() {
    const profile = this.active;
    if (!profile || !this.canSync(profile.id)) return;
    if (this.pending.has(profile.id) || this.writing.has(profile.id)) {
      this.statusFor(profile, "syncing");
      return;
    }
    this.statusFor(profile, "syncing");
    try {
      const remote = await this.api.getProfile(this.store, profile.id);
      // A late response cannot resurrect a deleted character or replace a local edit.
      if (this.active !== profile) return;
      if (remote && remote.updatedAt > profile.updatedAt) {
        this.replace(remote, false, "synced");
      } else if (!remote || profile.updatedAt > remote.updatedAt) {
        this.schedule(profile.id);
      } else {
        this.statusFor(profile, "synced");
      }
    } catch {
      this.statusFor(profile, "error");
    }
  }
}
