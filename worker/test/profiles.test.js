import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import worker from "../src/index.ts";

test("Wrangler binds the Global limiter with a 300 per 60 second threshold", () => {
  const file = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile);
  assert.equal(error, undefined);
  const binding = config.ratelimits.find((item) => item.name === "GLOBAL_LIMITER");
  assert.ok(binding);
  assert.match(binding.namespace_id, /^[1-9]\d*$/);
  assert.deepEqual(binding.simple, { limit: 300, period: 60 });
});

test("Global limits use three independent native keys and leave the original TC counter intact", async (t) => {
  const ip = "192.0.2.3";
  const key = "ratelimit:" + ip;
  const tc = { id: "Player01", name: "舊角色", purchased: ["C01"], wishlist: [], updatedAt: 10 };
  const values = new Map([[key, "299"], ["profile:" + tc.id, JSON.stringify(tc)]]);
  const counts = new Map([["global:shared:" + key, 299], ["global:accounts:" + key, 299]]);
  const reads = [];
  const writes = [];
  const env = {
    GLOBAL_LIMITER: {
      async limit({ key }) {
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        return { success: count <= 300 };
      },
    },
    TCSTORE: {
      get: async (k) => {
        reads.push(k);
        return values.get(k) ?? null;
      },
      put: async (k, v, options) => {
        writes.push([k, v, options]);
        values.set(k, v);
      },
    },
  };
  t.mock.method(console, "warn", () => {});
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
  const result = await readGroup();
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { linked: false, purchased: [] });
  assert.equal((await openAccount()).status, 404);
  assert.equal((await readGroup()).status, 429);
  assert.equal((await openAccount()).status, 429);
  assert.equal((await get("/global")).status, 404);
  assert.equal(values.get(key), "299");
  assert.deepEqual(writes, []);
  const last = await get("");
  assert.equal(last.status, 200);
  assert.deepEqual(await last.json(), tc);
  assert.equal(values.get(key), "300");
  assert.equal((await get("")).status, 429);
  assert.equal((await get("/global")).status, 404);
  assert.deepEqual([...counts], [
    ["global:shared:" + key, 301], ["global:accounts:" + key, 301], ["global:" + key, 2],
  ]);
  assert.deepEqual(writes, [[key, "300", { expirationTtl: 60 }]]);
  assert.deepEqual(reads.filter((k) => k.includes("ratelimit:")), [key, key]);
});

test("Global preflight skips limits, and rejected or unavailable limits never reach KV", async (t) => {
  const ip = "192.0.2.4";
  const id = "Player01";
  const profile = { store: "global", id, name: "Private", purchased: [], wishlist: [], updatedAt: 1 };
  const admin = { action: "open", code: "A-" + "a".repeat(24) };
  const routes = [
    ["profiles", "/global/profiles/" + id, "GET"],
    ["profiles", "/global/profiles/" + id, "PUT", profile],
    ["profiles", "/global/profiles/" + id, "DELETE"],
    ["shared", "/global/shared/" + id, "GET"],
    ["accounts", "/global/accounts", "POST", admin],
  ];
  const kv = t.mock.fn(async () => null);
  const logs = [];
  t.mock.method(console, "warn", (line) => logs.push(JSON.parse(line)));
  t.mock.method(console, "error", (line) => logs.push(JSON.parse(line)));
  for (const [scope, path, method, body] of routes) {
    const calls = [];
    const send = (verb, limiter) => worker.fetch(new Request("https://worker.test" + path, {
      method: verb,
      headers: { "CF-Connecting-IP": ip, "Content-Type": "application/json" },
      body: verb === "OPTIONS" ? undefined : JSON.stringify(body),
    }), { GLOBAL_LIMITER: limiter, TCSTORE: { get: kv, put: kv, delete: kv } });
    const denied = { limit: async ({ key }) => { calls.push(key); return { success: false }; } };
    const failed = { limit: async () => { throw new Error("unavailable " + id); } };
    const preflight = await send("OPTIONS", denied);
    assert.equal(preflight.status, 204);
    assert.deepEqual(calls, []);
    const blocked = await send(method, denied);
    const prefix = scope === "profiles" ? "global:" : "global:" + scope + ":";
    assert.deepEqual(calls, [prefix + "ratelimit:" + ip]);
    assert.equal(blocked.status, 429);
    assert.deepEqual(await blocked.json(), { error: "Rate limit exceeded" });
    for (const limiter of [failed, undefined]) {
      const unavailable = await send(method, limiter);
      assert.equal(unavailable.status, 503);
      assert.deepEqual(await unavailable.json(), { error: "Rate limiter unavailable" });
      for (const name of ["Access-Control-Allow-Origin", "Access-Control-Allow-Methods", "Access-Control-Allow-Headers"]) {
        assert.ok(preflight.headers.has(name));
        assert.equal(unavailable.headers.get(name), preflight.headers.get(name));
        assert.equal(blocked.headers.get(name), preflight.headers.get(name));
      }
    }
    assert.deepEqual(logs.splice(0), ["denied", "unavailable", "unavailable"].map((outcome) =>
      ({ event: "global_rate_limit", scope, outcome })));
  }
  assert.equal(kv.mock.callCount(), 0);
});

test("the Worker keeps the old TC key and isolates Global reads, writes and deletes", async () => {
  const id = "Twin0001";
  const tc = { id, name: "TC", purchased: ["C01"], wishlist: [], updatedAt: 1 };
  const global = { ...tc, store: "global", purchased: ["global:2"] };
  const values = new Map([[`profile:${id}`, JSON.stringify(tc)]]);
  const env = {
    GLOBAL_LIMITER: { limit: async () => ({ success: true }) },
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
