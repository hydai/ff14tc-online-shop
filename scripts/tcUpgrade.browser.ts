import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { test, type TestContext } from "node:test";
import { chromium, type BrowserContext, type Page } from "playwright";
import ts from "typescript";
import catalog from "../data/global.json";
import type { Profile, ProfileStore } from "../src/types";

// The Taiwan-only Pages release. Keep this fixed when master moves to Global.
const release = "cdc596222be4860bd79f0b79492321af58d164f0";
const site = "https://tc-shop.ff14.tw";
const api = "https://ffxiv-tc-profile-api.z54981220.workers.dev";
const key = "ffxiv-tc-profiles";
const load = createRequire(resolve("worker/package.json"));
type WorkerHandler = { fetch(request: Request, env: unknown): Promise<Response> };

function buildRelease(t: TestContext) {
  mkdirSync("build", { recursive: true });
  const cwd = mkdtempSync(resolve("build/tc-upgrade-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const tar = execFileSync("git", ["archive", release], { maxBuffer: 8 * 1024 * 1024 });
  execFileSync("tar", ["-x", "-C", cwd], { input: tar });
  const env: NodeJS.ProcessEnv = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
  delete env.NEXT_PUBLIC_SYNC_API_URL;
  if (readFileSync(join(cwd, "package-lock.json")).equals(readFileSync("package-lock.json"))) {
    symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "junction");
  } else {
    execFileSync("npm", ["ci"], { cwd, env, stdio: "inherit" });
  }
  execFileSync("npm", ["run", "build"], { cwd, env, stdio: "inherit" });
  return cwd;
}

function backend(root: string) {
  const { config, error } = ts.readConfigFile(join(root, "worker/wrangler.jsonc"), ts.sys.readFile);
  assert.equal(error, undefined);
  const kv = config.kv_namespaces.find((entry: { binding: string }) => entry.binding === "TCSTORE");
  assert.ok(kv?.id);
  return { name: config.name, namespace: kv.id };
}

async function saved(page: Page): Promise<ProfileStore> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
}

async function exportBackup(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByText("匯出 JSON", { exact: true }).click();
  return readFileSync(await (await download).path());
}

// Wait for the real debounced write. The old UI can still say 已同步 while it is pending.
async function edit(page: Page, change: () => Promise<void>, prefix = ""): Promise<Profile> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "PUT" && r.url().startsWith(api + prefix + "/profiles/")),
    change(),
  ]);
  assert.equal(response.status(), 200);
  const profile: Profile = response.request().postDataJSON();
  assert.equal(response.url(), api + prefix + "/profiles/" + profile.id);
  await page.getByText("已同步", { exact: true }).waitFor();
  return profile;
}

test("an open Taiwan release keeps syncing through a Worker upgrade alongside Global", async (t) => {
  assert.ok(existsSync("out/index.html"), "Run npm run build to export the storefront first");
  const dir = buildRelease(t);
  const { items } = JSON.parse(readFileSync(join(dir, "data/items.json"), "utf8"));
  // Only share the emulator if the two releases actually bind the same namespace.
  assert.deepEqual(backend("."), backend(dir));
  const previous: WorkerHandler = load(join(dir, "worker/src/index.ts")).default;
  const candidate: WorkerHandler = load("./src/index.ts").default;
  let worker = previous;
  const platform = await load("wrangler").getPlatformProxy({
    configPath: resolve("worker/wrangler.jsonc"), remoteBindings: false, persist: false, envFiles: [],
  });
  t.after(() => platform.dispose());
  const dispatch = (request: Request) => worker.fetch(request, platform.env);
  const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL, args: ["--host-resolver-rules=MAP * ~NOTFOUND"],
  });
  t.after(() => browser.close());
  const errors: string[] = [];

  // Keep the release URLs and Worker CORS headers intact. Every request ends
  // here, including images. Only the Global tab can load the current export.
  async function tab(context: BrowserContext, global = false) {
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (error) => errors.push(error.message));
    const root = global ? "out" : join(dir, "out");
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === api) {
        if (url.pathname.startsWith("/global/") !== global) errors.push("Wrong store: " + url.pathname);
        const result = await dispatch(new Request(url, {
          method: req.method(), headers: req.headers(), body: req.postData(),
        }));
        if (result.headers.get("access-control-allow-origin") !== site) errors.push("Invalid CORS origin");
        const missingProfile = req.method() === "GET" && result.status === 404 && url.pathname.includes("/profiles/");
        if (!result.ok && !missingProfile) errors.push(req.method() + " " + url.pathname + " " + result.status);
        return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: await result.text() });
      }
      if (req.resourceType() === "image") return route.fulfill({ path: join(root, "globe.svg") });
      if (url.origin !== site) {
        errors.push(url.href);
        return route.abort();
      }
      return route.fulfill({ path: join(root, url.pathname, url.pathname.endsWith("/") ? "index.html" : "") });
    });
    await page.goto(site + "/");
    if (!global) await page.waitForFunction((k) => !!localStorage.getItem(k), key);
    return page;
  }

  const desktop = await browser.newContext({ serviceWorkers: "block" });
  const old = await tab(desktop);
  const cards = old.locator("article");
  const initial = await edit(old, async () => {
    await cards.nth(0).getByLabel(/^標記已購買/).click();
    await cards.nth(1).getByLabel(/^加入願望清單/).click();
  });
  const { id } = initial;
  assert.match(id, /^[a-zA-Z0-9]{8}$/);
  assert.deepEqual(initial, {
    id, name: "光之戰士", purchased: [items[0].id], wishlist: [items[1].id], updatedAt: initial.updatedAt,
  });
  await old.getByRole("button", { name: initial.name, exact: true }).click();
  assert.equal(await old.locator("#profile-panel code").innerText(), id);
  const backup = await exportBackup(old);
  assert.deepEqual(JSON.parse(backup.toString()), initial);
  await old.keyboard.press("Escape");

  // Switch only the handler. Preserve the open document, localStorage and KV.
  const originalDocument = await old.locator("html").elementHandle();
  assert.ok(originalDocument);
  worker = candidate;
  const url = api + "/profiles/" + id;
  const preflight = await dispatch(new Request(url, { method: "OPTIONS", headers: {
    Origin: site, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type",
  } }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), site);
  assert.match(preflight.headers.get("access-control-allow-methods")!, /\bPUT\b/);
  assert.match(preflight.headers.get("access-control-allow-headers")!, /content-type/i);

  const mobile = await tab(await browser.newContext({
    serviceWorkers: "block", viewport: { width: 390, height: 844 },
  }));
  await mobile.getByRole("button", { name: "未選擇角色" }).click();
  const panel = mobile.locator("#profile-panel");
  await panel.getByLabel("分享碼").fill(id);
  // The release automatically re-saves a code import after two seconds.
  assert.deepEqual(await edit(mobile, () => panel.getByRole("button", { name: "匯入", exact: true }).click()), initial);
  assert.deepEqual(await saved(mobile), { version: 1, activeProfileId: id, profiles: [initial] });
  await mobile.keyboard.press("Escape");

  // The old file picker is only shown when another character is active.
  // Restore before further edits so the backup and the cloud copy agree.
  const other = { ...initial, id: "Keep0001", name: "原有角色" };
  const prior = { version: 1, activeProfileId: other.id, profiles: [other] };
  const restore = await browser.newContext({
    serviceWorkers: "block",
    storageState: { cookies: [], origins: [{ origin: site, localStorage: [{ name: key, value: JSON.stringify(prior) }] }] },
  });
  const reader = await tab(restore);
  await reader.getByText("已同步", { exact: true }).waitFor();
  await reader.getByRole("button", { name: other.name, exact: true }).click();
  const restored = await edit(reader, () => reader.locator('#profile-panel input[type=file]').setInputFiles({
    name: "tc-backup.json", mimeType: "application/json", buffer: backup,
  }));
  assert.deepEqual(restored, initial);
  assert.deepEqual(await saved(reader), { version: 1, activeProfileId: id, profiles: [other, initial] });
  assert.deepEqual(await exportBackup(reader), backup);
  await restore.close();

  const twin = { id, name: "國際光戰", store: "global", purchased: [], wishlist: [], updatedAt: 1 };
  await old.evaluate((profile) => {
    localStorage.setItem("ffxiv-store", "global");
    localStorage.setItem("ffxiv-global-profiles", JSON.stringify({
      version: 1, activeProfileId: profile.id, profiles: [profile],
    }));
  }, twin);
  const global = await tab(desktop, true);
  await global.getByText("已同步", { exact: true }).waitFor();
  const [changed, international] = await Promise.all([
    edit(old, async () => {
      await cards.nth(0).getByLabel(/^取消已購買/).click();
      await cards.nth(2).getByLabel(/^標記已購買/).click();
      await cards.nth(1).getByLabel(/^移出願望清單/).click();
      await cards.nth(3).getByLabel(/^加入願望清單/).click();
    }),
    edit(global, () => global.locator("article").first().getByLabel(/^標記已購買/).click(), "/global"),
  ]);
  assert.deepEqual(changed, { ...initial, purchased: [items[2].id], wishlist: [items[3].id], updatedAt: changed.updatedAt });
  assert.ok(changed.updatedAt > initial.updatedAt);
  assert.deepEqual(international, { ...twin, purchased: [catalog.jp.items[0].id], updatedAt: international.updatedAt });
  assert.ok(international.updatedAt > twin.updatedAt);

  async function refocus(page: Page, expected: Profile) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === url && r.request().method() === "GET"),
      page.evaluate(() => window.dispatchEvent(new Event("focus"))),
    ]);
    assert.deepEqual(await response.json(), expected);
    await page.waitForFunction(({ key, at }) => JSON.parse(localStorage.getItem(key)!).profiles[0].updatedAt === at,
      { key, at: expected.updatedAt });
    assert.deepEqual(await saved(page), { version: 1, activeProfileId: id, profiles: [expected] });
  }
  await refocus(mobile, changed);
  await mobile.locator("article").nth(3).getByLabel(/^移出願望清單/).waitFor();
  const final = await edit(mobile, () => mobile.locator("article").nth(3).getByLabel(/^標記已購買/).click());
  assert.deepEqual(final, { ...changed, purchased: [items[2].id, items[3].id], updatedAt: final.updatedAt });
  assert.ok(final.updatedAt > changed.updatedAt);
  await refocus(old, final);
  await cards.nth(3).getByLabel(/^取消已購買/).waitFor();
  assert.ok(await originalDocument.evaluate((el) => el.isConnected));
  await old.getByRole("button", { name: initial.name, exact: true }).click();
  assert.deepEqual(JSON.parse((await exportBackup(old)).toString()), final);
  assert.equal(await platform.env.TCSTORE.get("profile:" + id), JSON.stringify(final));
  assert.equal(await platform.env.TCSTORE.get("global:profile:" + id), JSON.stringify(international));
  assert.deepEqual(await global.evaluate(() => JSON.parse(localStorage.getItem("ffxiv-global-profiles")!)),
    { version: 1, activeProfileId: id, profiles: [international] });
  assert.deepEqual(await (await previous.fetch(new Request(url), platform.env)).json(), final);
  assert.deepEqual(errors, []);
});
