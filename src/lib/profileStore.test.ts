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
