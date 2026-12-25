import assert from "node:assert/strict";
import { test } from "node:test";
import catalogs from "../../data/global.json";
import { accountProducts } from "../../scripts/accountProducts.ts";
import { maxMembers } from "../../src/lib/cloudAccount.ts";
import products from "../src/account-products.json";
import worker from "../src/index.ts";

const code = "A-" + "a".repeat(24);
const another = "A-" + "b".repeat(24);
const [mount, extra] = products;
const single = catalogs.jp.items.find((item) => item.delivery === "character").id;
const buyer = { id: "Player01", name: "小光", store: "global", purchased: [mount, single, "global:9999999"],
  wishlist: [extra], updatedAt: 10 };
const alt = { ...buyer, id: "Player02", name: "小月", purchased: [], wishlist: [mount] };
const other = { ...buyer, id: "Player03", name: "小星", purchased: [mount, extra] };
const members = [buyer, alt].map((p) => "G-" + p.id);
const create = { action: "create", code, members };
const profile = (p) => "/global/profiles/" + p.id;

function fixture() {
  const values = new Map([buyer, alt, other].map((p) => ["global:profile:" + p.id, JSON.stringify(p)]));
  const env = {
    GLOBAL_LIMITER: { limit: async () => ({ success: true }) },
    TCSTORE: {
      get: async (key) => values.get(key) ?? null,
      put: async (key, value) => values.set(key, value),
      delete: async (key) => values.delete(key),
    },
  };
  const request = (path, method = "GET", body) => worker.fetch(new Request("https://worker.test" + path, {
    method, body, headers: { "Content-Type": "application/json" },
  }), env);
  const admin = (body) => request("/global/accounts", "POST", JSON.stringify(body));
  const shared = async (p) => {
    const response = await request("/global/shared/" + p.id);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    return response.json();
  };
  return { request, admin, shared, values, env };
}

test("the Worker account-wide allowlist matches the stored JP and US catalogs", () => {
  assert.deepEqual(products, accountProducts(catalogs));
  assert.throws(() => accountProducts({
    jp: { items: [{ id: mount, delivery: "account" }] },
    us: { items: [{ id: mount, delivery: "character" }] },
  }), /Conflicting/);
});

test("a Global character gets only shared IDs, never other profiles, private items or the admin code", async () => {
  const { request, admin, shared, values } = fixture();
  assert.deepEqual(await shared(alt), { linked: false, purchased: [] });
  const response = await admin(create);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await response.json(), { profiles: [buyer, alt] });
  assert.deepEqual(await shared(alt), { linked: true, purchased: [mount] });
  assert.deepEqual(await shared(buyer), { linked: true, purchased: [] });
  assert.deepEqual(await (await request(profile(alt))).json(), alt);
  assert.deepEqual(await (await admin({ action: "open", code })).json(), { profiles: [buyer, alt] });
  assert.ok(!JSON.stringify([...values]).includes(code));
  assert.equal((await request(profile(alt), "DELETE")).status, 409);
  assert.equal((await request("/shared/" + alt.id)).status, 404);
  assert.equal((await request("/accounts", "POST", JSON.stringify(create))).status, 404);
  assert.equal((await request("/global/accounts", "GET")).status, 405);
  assert.match((await request("/global/accounts", "OPTIONS")).headers.get("Access-Control-Allow-Methods"), /POST/);
  assert.doesNotMatch((await request("/profiles/" + alt.id, "OPTIONS")).headers.get("Access-Control-Allow-Methods"), /POST/);
});

test("new members inherit immediately, buyer edits and unlinking never rewrite another profile", async () => {
  const { request, admin, shared, values } = fixture();
  await admin(create);
  const member = "G-" + other.id;
  assert.equal((await admin({ action: "add", code, member })).status, 200);
  assert.deepEqual(await shared(other), { linked: true, purchased: [mount] });
  assert.deepEqual((await shared(alt)).purchased, [mount, extra].sort());
  await request(profile(buyer), "PUT", JSON.stringify({ ...buyer, purchased: [] }));
  assert.deepEqual((await shared(alt)).purchased, [mount, extra].sort());
  await request(profile(other), "PUT", JSON.stringify({ ...other, purchased: [extra] }));
  assert.deepEqual((await shared(alt)).purchased, [extra]);
  assert.equal((await admin({ action: "remove", code, member })).status, 200);
  assert.deepEqual(await shared(alt), { linked: true, purchased: [] });
  assert.deepEqual(await shared(other), { linked: false, purchased: [] });
  assert.deepEqual((await (await request(profile(other))).json()).purchased, [extra]);
  assert.equal((await admin({ action: "create", code: another, members: [member] })).status, 200);
  assert.equal((await admin({ action: "dissolve", code })).status, 200);
  assert.equal((await admin({ action: "open", code })).status, 404);
  assert.deepEqual(await shared(alt), { linked: false, purchased: [] });
  assert.equal(values.get("global:profile:" + alt.id), JSON.stringify(alt));
  assert.equal((await request(profile(alt), "DELETE")).status, 200);
});

test("membership edits require valid Global codes, synced profiles and explicit admin access", async () => {
  const { request, admin, shared, values } = fixture();
  const tc = { ...alt, store: "tc", id: "Taiwan01", wishlist: [] };
  values.set("profile:" + tc.id, JSON.stringify(tc));
  for (const invalid of [[], [buyer.id], ["G-" + alt.id, "G-" + alt.id], [code],
    Array.from({ length: maxMembers + 1 }, (_, i) => "G-" + String(i).padStart(8, "0"))]) {
    assert.equal((await admin({ ...create, members: invalid })).status, 400);
  }
  assert.equal((await admin({ ...create, members: [...members, "G-" + tc.id] })).status, 422);
  assert.deepEqual(await shared(alt), { linked: false, purchased: [] });
  assert.equal((await request("/global/accounts", "POST", "{")).status, 400);
  assert.equal((await request("/global/accounts", "POST", "x".repeat(2049))).status, 413);
  assert.equal((await admin(create)).status, 200);
  assert.equal((await admin({ ...create, code: another })).status, 409);
  for (const action of ["open", "add", "remove", "dissolve"]) {
    for (const invalid of [alt.id, "G-" + alt.id, "", null]) {
      assert.equal((await admin({ action, code: invalid, member: members[0] })).status, 400);
    }
    assert.equal((await admin({ action, code: another, member: members[0] })).status, 404);
  }
  assert.equal((await admin({ action: "add", code, member: members[0] })).status, 409);
  assert.deepEqual(await shared(alt), { linked: true, purchased: [mount] });
  assert.equal(values.get("profile:" + tc.id), JSON.stringify(tc));
});

test("an interrupted link and stale membership indexes grant no access", async () => {
  const { admin, shared, values, env } = fixture();
  const put = env.TCSTORE.put;
  env.TCSTORE.put = async (key, value) => {
    if (key.startsWith("global:account:")) throw new Error("KV unavailable");
    return put(key, value);
  };
  assert.equal((await admin(create)).status, 503);
  assert.deepEqual(await shared(alt), { linked: false, purchased: [] });
  env.TCSTORE.put = put;
  assert.equal((await admin(create)).status, 200);
  values.delete("global:membership:" + buyer.id);
  assert.deepEqual(await shared(alt), { linked: true, purchased: [] });
  assert.equal((await admin({ action: "open", code })).status, 409);
  assert.equal((await admin({ action: "create", code: another, members: [members[0]] })).status, 200);
  assert.equal((await admin({ action: "dissolve", code })).status, 200);
  assert.deepEqual(await shared(alt), { linked: false, purchased: [] });
  assert.deepEqual(await shared(buyer), { linked: true, purchased: [] });
});
