import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../src/index.ts";

test("Global requests cannot consume the existing TC rate limit for the same IP", async () => {
  const ip = "192.0.2.3";
  const key = "ratelimit:" + ip;
  const tc = { id: "Player01", name: "舊角色", purchased: ["C01"], wishlist: [], updatedAt: 10 };
  const values = new Map([[key, "299"], ["profile:" + tc.id, JSON.stringify(tc)]]);
  const env = { TCSTORE: {
    get: async (k) => values.get(k) ?? null,
    put: async (k, v) => values.set(k, v),
  } };
  const get = (prefix) => worker.fetch(new Request(`https://worker.test${prefix}/profiles/${tc.id}`, {
    headers: { "CF-Connecting-IP": ip },
  }), env);
  const readGroup = () => worker.fetch(new Request("https://worker.test/global/shared/" + tc.id, {
    headers: { "CF-Connecting-IP": ip },
  }), env);
  const openAccount = () => worker.fetch(new Request("https://worker.test/global/accounts", {
    method: "POST",
    headers: { "CF-Connecting-IP": ip, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "open", code: "A-" + "a".repeat(24) }),
  }), env);
  // The new polling and management routes each have only one request left.
  // Exhaust both from the same IP as an existing Taiwan player.
  values.set("global:shared:" + key, "299");
  values.set("global:accounts:" + key, "299");
  const result = await readGroup();
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { linked: false, purchased: [] });
  assert.equal((await openAccount()).status, 404);
  assert.equal((await readGroup()).status, 429);
  assert.equal((await openAccount()).status, 429);
  assert.equal((await get("/global")).status, 404);
  assert.equal(values.get(key), "299");
  const last = await get("");
  assert.equal(last.status, 200);
  assert.deepEqual(await last.json(), tc);
  assert.equal(values.get(key), "300");
  assert.equal((await get("")).status, 429);
  assert.equal((await get("/global")).status, 404);
  assert.equal(values.get("global:" + key), "2");
});

test("the Worker keeps the old TC key and isolates Global reads, writes and deletes", async () => {
  const id = "Twin0001";
  const tc = { id, name: "TC", purchased: ["C01"], wishlist: [], updatedAt: 1 };
  const global = { ...tc, store: "global", purchased: ["global:2"] };
  const values = new Map([[`profile:${id}`, JSON.stringify(tc)]]);
  const env = {
    TCSTORE: {
      get: async (key) => values.get(key) ?? null,
      put: async (key, value) => values.set(key, value),
      delete: async (key) => values.delete(key),
    },
  };
  const request = (method, path, body) => worker.fetch(new Request("https://worker.test" + path, {
    method, body: JSON.stringify(body),
  }), env);
  const a = "/profiles/" + id;
  const b = "/global/profiles/" + id;
  assert.equal((await request("OPTIONS", b)).status, 204);
  assert.equal((await request("GET", b)).status, 404);
  assert.equal((await request("PUT", b, global)).status, 200);
  assert.equal((await request("PUT", a, global)).status, 400);
  assert.equal((await request("PUT", b, tc)).status, 400);
  assert.equal((await request("PUT", b, { ...global, id: "Other000" })).status, 400);
  assert.equal((await request("PUT", b, { ...global, wishlist: tc.purchased })).status, 400);
  assert.equal((await request("PUT", a, { ...tc, purchased: global.purchased })).status, 400);
  assert.deepEqual(await (await request("GET", a)).json(), tc);
  assert.deepEqual(await (await request("GET", b)).json(), global);
  assert.equal((await request("DELETE", b)).status, 200);
  assert.equal((await request("GET", b)).status, 404);
  assert.deepEqual(await (await request("GET", a)).json(), tc);
  assert.equal((await request("DELETE", a)).status, 200);
  assert.ok(!values.has(`profile:${id}`));
});
