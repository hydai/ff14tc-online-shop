import assert from "node:assert/strict";
import { test } from "node:test";
import type { Profile, Store } from "../types";
import { parseCode, shareCode, validProfile } from "./profileSchema";
import { ProfileController } from "./profileStore";
import { getProfile, putProfile } from "./syncApi";

const id = "Twin0001";
const tc: Profile = { id, name: "繁中角色", purchased: ["C01"], wishlist: [], updatedAt: 10 };
const global: Profile = { ...tc, store: "global", name: "國際角色", purchased: ["global:1"] };
const saved = (p: Profile) => JSON.stringify({ version: 1, activeProfileId: p.id, profiles: [p] });

function storage(seed: Record<string, string> = {}) {
  return {
    getItem: (key: string) => seed[key] ?? null,
    setItem(key: string, raw: string) { seed[key] = raw; },
  };
}

function api() {
  const calls: [Store, Profile][] = [];
  const reads: [Store, string][] = [];
  return {
    calls, reads,
    async getProfile(store: Store, key: string): Promise<Profile | null> {
      reads.push([store, key]);
      return null;
    },
    async putProfile(store: Store, p: Profile) {
      calls.push([store, p]);
      return true;
    },
  };
}

test("TC share codes and untagged backups remain TC even when empty", () => {
  assert.equal(shareCode("tc", id), id);
  assert.equal(shareCode("global", id), "G-" + id);
  assert.equal(parseCode("tc", " " + id), id);
  assert.equal(parseCode("global", "G-" + id), id);
  assert.equal(parseCode("tc", "G-" + id), null);
  assert.equal(parseCode("global", id), null);
  assert.equal(parseCode("tc", "../bad01"), null);
  assert.ok(validProfile("tc", tc));
  assert.ok(!validProfile("global", { ...tc, purchased: [] }));
  assert.equal(validProfile("tc", global), false);
  assert.ok(!validProfile("global", { ...global, wishlist: ["C01"] }));
  assert.ok(!validProfile("tc", { ...tc, wishlist: ["global:1"] }));
  assert.ok(!validProfile("global", { ...global, purchased: ["global:0"] }));
});

test("old TC local names and imported IDs cannot hide other characters or leak into sync", async () => {
  const legacy = [
    { ...tc, id: "Long0001", name: "光".repeat(51) },
    { ...tc, id: "None0001", name: "" },
    { ...tc, id: "old-local-id", name: "舊版匯入" },
  ];
  const profiles = [tc, ...legacy];
  const raw = JSON.stringify({ version: 1, activeProfileId: id, profiles }, null, 2);
  const remote = api();
  const c = new ProfileController("tc", remote);
  const local = storage({ [c.key]: raw });
  c.load(local);
  assert.deepEqual(c.active, tc);
  assert.equal(local.getItem(c.key), raw);
  c.toggle("wishlist", "C02");
  c.flush();
  assert.deepEqual(remote.calls, [["tc", c.active]]);
  for (const p of legacy) {
    assert.ok(!validProfile("tc", { ...p }));
    assert.ok(!validProfile("global", { ...p, store: "global", purchased: [] }));
    c.switchProfile(p.id);
    await c.pull();
    assert.deepEqual(c.active, p);
    c.toggle("wishlist", "C03");
    c.flush();
    assert.equal(c.getSnapshot().status, "local");
    const restored = new ProfileController("tc", remote);
    restored.load(storage());
    assert.ok(restored.importProfile(c.active));
    assert.deepEqual(restored.active, c.active);
    assert.equal(restored.getSnapshot().status, "local");
  }
  assert.deepEqual(remote.reads, []);
  assert.equal(remote.calls.length, 1);
  const reloaded = new ProfileController("tc", remote);
  reloaded.load(local);
  assert.deepEqual(reloaded.getSnapshot().data.profiles.map((p) => p.name), profiles.map((p) => p.name));
  reloaded.switchProfile(legacy[0].id);
  reloaded.renameProfile(legacy[0].id, "小光");
  reloaded.flush();
  assert.deepEqual(remote.calls[1], ["tc", reloaded.active]);
  assert.deepEqual(reloaded.active?.wishlist, ["C03"]);
  assert.equal(reloaded.active?.store, undefined);
});

test("opening or focusing TC cannot overwrite an older or absent cloud record", async () => {
  for (const response of [null, { ...tc, updatedAt: 9, name: "另一台裝置" }, tc]) {
    const remote = api();
    const c = new ProfileController("tc", { ...remote, getProfile: async () => response });
    const raw = saved(tc);
    const local = storage({ [c.key]: raw });
    c.load(local);
    await c.pull();
    await c.pull();
    c.flush();
    assert.deepEqual(remote.calls, []);
    assert.equal(local.getItem(c.key), raw);
    assert.equal(c.getSnapshot().status, response === tc ? "synced" : "offline");
    c.toggle("purchased", "C02");
    c.flush();
    assert.deepEqual(remote.calls, [["tc", c.active]]);
  }
});

test("TC can explicitly retry an unsynced save after checking the remote revision", async () => {
  const remote = api();
  const c = new ProfileController("tc", remote);
  c.load(storage({ [c.key]: saved(tc) }));
  await c.pull();
  await c.pull({ uploadIfNewer: true });
  c.flush();
  assert.deepEqual(remote.reads, [["tc", id], ["tc", id]]);
  assert.deepEqual(remote.calls, [["tc", tc]]);
});

test("a TC JSON restore still checks the remote revision before syncing", async () => {
  for (const response of [null, { ...tc, updatedAt: 11, wishlist: ["C03"] }]) {
    const remote = api();
    const c = new ProfileController("tc", { ...remote, getProfile: async () => response });
    c.load(storage());
    assert.ok(c.importProfile(tc));
    await Promise.resolve();
    c.flush();
    assert.deepEqual(c.active, response ?? tc);
    assert.deepEqual(remote.calls, response ? [] : [["tc", tc]]);
  }
});

test("same-ID characters and edits use independent local saves and cloud writes", () => {
  const local = storage({ "ffxiv-tc-profiles": saved(tc), "ffxiv-global-profiles": saved(global) });
  const remote = api();
  const a = new ProfileController("tc", remote);
  const b = new ProfileController("global", remote);
  a.load(local);
  b.load(local);
  assert.equal(a.importProfile(global), false);
  assert.equal(b.importProfile(tc), false);
  b.toggle("wishlist", "global:3");
  b.toggle("purchased", "C01");
  assert.equal(local.getItem(a.key), saved(tc));
  assert.deepEqual(b.active?.purchased, global.purchased);
  a.toggle("purchased", "C02");
  a.flush();
  b.flush();
  assert.deepEqual(remote.calls, [["tc", a.active], ["global", b.active]]);
  assert.equal(local.getItem(a.key), saved(a.active!));
  assert.equal(local.getItem(b.key), saved(b.active!));
});

test("both legacy migrations run once and old Global data needs explicit opt-in", async () => {
  const legacy = JSON.stringify({ purchased: ["global:9"], wishlist: ["global:11"] });
  const local = storage({
    "ffxiv-global-list-v1": legacy,
    "ffxiv-tc-purchased": '["T01"]', "ffxiv-tc-wishlist": '["T02"]',
  });
  const remote = api();
  const a = new ProfileController("tc", remote);
  a.load(local);
  assert.deepEqual(a.active?.purchased, ["T01"]);
  assert.deepEqual(a.active?.wishlist, ["T02"]);
  const b = new ProfileController("global", remote);
  b.load(local);
  const migratedId = b.active!.id;
  b.toggle("purchased", "global:42");
  b.flush();
  await b.pull();
  assert.deepEqual(remote.reads, []);
  assert.deepEqual(remote.calls, []);
  assert.equal(b.getSnapshot().status, "local");
  const next = new ProfileController("global", remote);
  next.load(local);
  assert.equal(next.active?.id, migratedId);
  assert.deepEqual(next.active?.purchased, ["global:9", "global:42"]);
  next.enableSync();
  next.flush();
  assert.deepEqual(remote.calls, [["global", next.active]]);
  assert.equal(local.getItem("ffxiv-global-list-v1"), legacy);
  assert.equal(local.getItem("ffxiv-tc-purchased"), '["T01"]');
});

test("edits queued for two different characters flush once each, even after switching", () => {
  const remote = api();
  const c = new ProfileController("global", remote);
  c.load(storage());
  c.createProfile("One");
  c.toggle("purchased", "global:1");
  const first = c.active!;
  c.createProfile("Two");
  c.toggle("wishlist", "global:2");
  const second = c.active!;
  c.switchProfile(first.id);
  c.flush();
  c.flush();
  assert.deepEqual(remote.calls, [["global", first], ["global", second]]);
  assert.deepEqual(first.wishlist, []);
  assert.deepEqual(second.purchased, []);
});

test("two tabs editing one Global character send the latest combined list once", () => {
  const local = storage({ "ffxiv-global-profiles": saved(global) });
  const remote = api();
  const jp = new ProfileController("global", remote);
  const us = new ProfileController("global", remote);
  jp.load(local);
  jp.toggle("wishlist", "global:2");
  us.load(local);
  us.toggle("purchased", "global:3");
  jp.load(local);
  jp.flush();
  us.flush();
  assert.deepEqual(jp.active?.wishlist, ["global:2"]);
  assert.deepEqual(jp.active?.purchased, ["global:1", "global:3"]);
  assert.deepEqual(remote.calls, [["global", us.active]]);
});

test("importing an older backup on a new device keeps the newer cloud save", async () => {
  const remote = api();
  const newer = { ...global, name: "Newer", updatedAt: 11 };
  const c = new ProfileController("global", { ...remote, getProfile: async () => newer });
  c.load(storage());
  assert.ok(c.importProfile(global));
  await Promise.resolve();
  c.flush();
  assert.deepEqual(c.active, newer);
  assert.deepEqual(remote.calls, []);
});

test("late pulls cannot replace edits or resurrect a deleted character", async () => {
  for (const remove of [false, true]) {
    const remote = api();
    const c = new ProfileController("global", {
      ...remote, getProfile: async () => ({ ...global, name: "Old", updatedAt: 9999999999999 }),
    });
    c.load(storage({ [c.key]: saved(global) }));
    const pending = c.pull();
    c.renameProfile(id, "New");
    if (remove) c.deleteProfile(id);
    await pending;
    assert.equal(c.active?.name, remove ? undefined : "New");
    c.flush();
    assert.equal(remote.calls.length, remove ? 0 : 1);
  }
});

test("remote reads apply newer profiles without an echoed write", async () => {
  const remote = api();
  const newer = { ...tc, updatedAt: 20, wishlist: ["C03"] };
  const c = new ProfileController("tc", { ...remote, getProfile: async () => newer });
  const local = storage({ [c.key]: saved(tc) });
  c.load(local);
  await c.pull();
  c.flush();
  assert.equal(local.getItem(c.key), saved(newer));
  assert.deepEqual(remote.calls, []);
  assert.equal(c.getSnapshot().status, "synced");
});

test("a TC read finishing after the player leaves the store cannot change the local save", async () => {
  const remote = api();
  const c = new ProfileController("tc", {
    ...remote, getProfile: async () => ({ ...tc, updatedAt: 20, wishlist: ["C03"] }),
  });
  const local = storage({ [c.key]: saved(tc) });
  c.load(local);
  const pending = c.pull();
  c.leave();
  await pending;
  assert.equal(local.getItem(c.key), saved(tc));
  assert.deepEqual(remote.calls, []);
  c.load(local);
  await c.pull();
  assert.deepEqual(c.active?.wishlist, ["C03"]);
});

test("a delayed TC storage event cannot let a stale tab overwrite another tab's edits", async () => {
  for (const operation of ["read", "write"]) {
    const remote = api();
    const first = new ProfileController("tc", {
      ...remote, getProfile: async () => ({ ...tc, updatedAt: 20, wishlist: ["C03"] }),
    });
    const second = new ProfileController("tc", remote);
    const local = storage({ [first.key]: saved(tc) });
    first.load(local);
    second.load(local);
    const pending = operation === "read" ? first.pull() : first.toggle("purchased", "C02");
    second.toggle("wishlist", "C04");
    // The browser has written the new value but hasn't delivered the event to the first tab.
    first.flush();
    await pending;
    assert.equal(local.getItem(first.key), saved(second.active!));
    assert.deepEqual(second.active?.wishlist, ["C04"]);
    assert.deepEqual(second.active?.purchased, operation === "read" ? ["C01"] : ["C01", "C02"]);
    assert.deepEqual(remote.calls, []);
    second.flush();
    assert.deepEqual(remote.calls, [["tc", second.active]]);
  }
});

test("a damaged TC save cannot be replaced by a legacy list or temporary edits", async () => {
  for (const raw of ["{", saved(global), saved({ ...tc, purchased: ["global:1"] })]) {
    const remote = api();
    const c = new ProfileController("tc", remote);
    const local = storage({ [c.key]: raw, "ffxiv-tc-purchased": '["C01"]' });
    c.load(local);
    c.toggle("wishlist", "C02");
    await c.pull();
    c.leave();
    assert.equal(c.getSnapshot().status, "temporary");
    assert.equal(local.getItem(c.key), raw);
    assert.deepEqual(remote.calls, []);
    assert.deepEqual(remote.reads, []);
  }
});

test("two TC tabs checking the same item before a storage event cannot undo each other", () => {
  const local = storage({ "ffxiv-tc-profiles": saved(tc) });
  const remote = api();
  const tabs = [new ProfileController("tc", remote), new ProfileController("tc", remote)];
  for (const tab of tabs) tab.load(local);
  for (const tab of tabs) tab.toggle("wishlist", "C02");
  for (const tab of tabs) {
    tab.flush();
    assert.deepEqual(tab.active?.wishlist, ["C02"]);
  }
  assert.deepEqual(remote.calls, [["tc", tabs[0].active]]);
});

test("a click before TC initialization cannot strand an existing character in a temporary session", () => {
  const local = storage({ "ffxiv-tc-profiles": saved(tc) });
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: { localStorage: local }, configurable: true });
  try {
    const c = new ProfileController("tc", api());
    c.toggle("wishlist", "C02");
    c.load();
    assert.deepEqual(c.active, tc);
    assert.equal(c.getSnapshot().status, "offline");
    assert.equal(local.getItem(c.key), saved(tc));
  } finally {
    if (original) Object.defineProperty(globalThis, "window", original);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("leaving a TC page sends only the pending edit with its original endpoint and payload", (t) => {
  const requests: [string, RequestInit][] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    requests.push([new URL(url).pathname, init]);
    return Response.json({ ok: true });
  });
  const c = new ProfileController("tc");
  c.load(storage({ [c.key]: saved(tc) }));
  c.toggle("wishlist", "C02");
  c.leave(true);
  c.leave(true);
  assert.equal(requests.length, 1);
  const [path, request] = requests[0];
  assert.equal(path, "/profiles/" + tc.id);
  assert.equal(request.method, "PUT");
  assert.equal(request.keepalive, true);
  assert.deepEqual(JSON.parse(String(request.body)), c.active);
});

test("corrupt and blocked saves remain untouched and never sync temporary edits", async () => {
  const remote = api();
  for (const local of [
    storage({ "ffxiv-global-profiles": saved(tc) }),
    storage({ "ffxiv-global-list-v1": "invalid" }),
    { ...storage(), setItem: () => { throw new Error("full"); } },
  ]) {
    const c = new ProfileController("global", remote);
    const original = local.getItem(c.key);
    c.load(local);
    c.toggle("wishlist", "global:9");
    assert.equal(c.getSnapshot().status, "temporary");
    assert.deepEqual(c.active?.wishlist, ["global:9"]);
    c.flush();
    await c.pull();
    assert.equal(local.getItem(c.key), original);
  }
  assert.deepEqual(remote.calls, []);
  assert.deepEqual(remote.reads, []);
});

test("Global rejects a mismatched remote response or missing API without falling back to TC", async (t) => {
  const paths: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    paths.push(new URL(url).pathname);
    return paths.length === 1 ? Response.json(tc) : new Response(null, { status: 404 });
  });
  await assert.rejects(getProfile("global", id), /Invalid remote profile/);
  assert.equal(await getProfile("global", id), null);
  assert.equal(await putProfile("global", global), false);
  await assert.rejects(putProfile("tc", global), /Invalid profile/);
  assert.deepEqual(paths, Array(3).fill("/global/profiles/" + id));
});
