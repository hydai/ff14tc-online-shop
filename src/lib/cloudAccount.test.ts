import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAccounts, rememberAccount } from "../app/global/managedAccounts";
import { isAccountCode, validAccountProfiles, validSharing } from "./cloudAccount";
import { getSharing, manageAccount } from "./cloudAccountApi";
import { parseCode } from "./profileSchema";

const code = "A-" + "1".repeat(24);
const second = "A-" + "b".repeat(24);
const a = "Player01";
const b = "Player02";
const c = "Player03";
const profile = { id: a, name: "A", store: "global", purchased: ["global:1"], wishlist: [], updatedAt: 10 };

test("account and character codes are separate and only opted-in browsers store admin codes", () => {
  assert.ok(isAccountCode(code));
  assert.equal(parseCode("global", code), null);
  assert.equal(parseCode("tc", code), null);
  for (const wrong of [a, "G-" + a, "A-" + a, code + "0", null]) assert.ok(!isAccountCode(wrong));
  const first = { code, members: [a, b] };
  const next = { code: second, members: [b, c] };
  const stored = rememberAccount([first], next);
  assert.deepEqual(first.members, [a, b]);
  assert.deepEqual(stored, [{ code, members: [a] }, next]);
  assert.deepEqual(parseAccounts(null), []);
  assert.deepEqual(parseAccounts(JSON.stringify({ version: 1, accounts: stored })), stored);
  assert.deepEqual(rememberAccount(stored, { code, members: [] }), [next]);
  for (const accounts of [[first, next], [first, { code, members: [c] }], [null], [{ code, members: [a, a] }],
    [{ code: "G-" + b, members: [a] }]]) {
    assert.throws(() => parseAccounts(JSON.stringify({ version: 1, accounts })));
  }
});

test("malformed or mixed account results cannot trigger a partial character import", async (t) => {
  assert.ok(validSharing({ linked: true, purchased: ["global:1"] }));
  assert.ok(!validSharing({ linked: true, purchased: ["C01"] }));
  assert.ok(!validSharing({ linked: false, purchased: ["global:1"] }));
  assert.ok(validAccountProfiles([profile]));
  for (const invalid of [[], [profile, profile], [profile, { ...profile, id: b, store: "tc" }], [profile, null]]) {
    assert.ok(!validAccountProfiles(invalid));
  }
  const urls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    urls.push(new URL(url).pathname);
    assert.equal(init.cache, "no-store");
    if (init.method === "POST") {
      assert.deepEqual(JSON.parse(String(init.body)), { action: "open", code });
      return Response.json({ profiles: [profile, null] });
    }
    return Response.json({ linked: true, purchased: ["C01"] });
  });
  await assert.rejects(manageAccount({ action: "open", code }), /Invalid account profiles/);
  const signal = new AbortController().signal;
  await assert.rejects(getSharing(a, signal), /Invalid sharing data/);
  await assert.rejects(getSharing(code, signal), /Invalid Global ID/);
  assert.deepEqual(urls, ["/global/accounts", "/global/shared/" + a]);
});
