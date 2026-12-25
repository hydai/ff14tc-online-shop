import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { chromium, type Page } from "playwright";
import data from "../data/global.json";
import tc from "../data/items.json";
import mapping from "../data/product-mapping.json";
import { accountGroupsKey } from "../src/lib/accountGroups";
import { accountsKey } from "../src/app/global/managedAccounts";
import type { Profile, Store } from "../src/types";
import type { Language } from "../src/lib/storeText";
import type { Region } from "../src/lib/regionalPrices";

const base = "https://shop.test";
const tcNames = new Map(tc.items.map((item) => [item.id, item.name]));
const traditionalNames = new Map(Object.entries(mapping).map(([id, globalId]) => [globalId, tcNames.get(id)!]));

// Exercise the actual static export without a web server or external requests.
async function openStore(t: TestContext, width = 390, locale = "zh-TW") {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const context = await browser.newContext({ locale, viewport: { width, height: 844 }, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const remote = new Map<string, Profile>();
  const errors: string[] = [];
  const writes: Profile[] = [];
  const reads: string[] = [];
  const requests = new Set<string>();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.add(url.href);
    if (url.pathname.startsWith("/global/shared/")) {
      return route.fulfill({ json: { linked: false, purchased: [] }, headers: { "access-control-allow-origin": base } });
    }
    if (/^\/(global\/)?profiles\//.test(url.pathname)) {
      const headers = {
        "access-control-allow-origin": base,
        "access-control-allow-methods": "GET, PUT, OPTIONS",
        "access-control-allow-headers": "Content-Type",
      };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (request.method() === "PUT") {
        const profile = request.postDataJSON();
        remote.set(url.pathname, profile);
        writes.push(profile);
        return route.fulfill({ json: {}, headers });
      }
      reads.push(url.pathname);
      if (remote.has(url.pathname)) return route.fulfill({ json: remote.get(url.pathname), headers });
      return route.fulfill({ status: 404, json: {}, headers });
    }
    if (request.resourceType() === "image") return route.fulfill({ path: "out/globe.svg" });
    if (url.origin !== base) {
      errors.push(request.url());
      return route.abort();
    }
    const path = join("out", url.pathname, url.pathname.endsWith("/") ? "index.html" : "");
    return route.fulfill({ path });
  });
  return { page, remote, writes, reads, errors, requests };
}

// A returning Global player. Never overwrite changes made before a reload.
async function visitGlobal(page: Page, region: Region) {
  await page.addInitScript((region) => {
    if (localStorage.getItem("ffxiv-store") !== null) return;
    localStorage.setItem("ffxiv-store", "global");
    localStorage.setItem("ffxiv-global-region", region);
  }, region);
  await page.goto(base);
  await page.locator("main [role=switch]").nth(2).waitFor();
}

async function switchStore(page: Page, next: Store) {
  const toggle = page.locator("#profile-toggle");
  await toggle.click();
  const selector = page.locator("#profile-panel [role=group]").first();
  const choices = selector.getByRole("button");
  assert.equal(await choices.count(), 2);
  await choices.nth(next === "tc" ? 0 : 1).click();
  await page.locator("#store-region").waitFor({ state: next === "tc" ? "detached" : "visible" });
  assert.equal(await choices.nth(next === "tc" ? 0 : 1).getAttribute("aria-pressed"), "true");
  await toggle.click();
  assert.equal(page.url(), base + "/");
}

async function settings(page: Page, options: { region?: Region; ui?: Language; product?: Language }) {
  const toggle = page.locator("#profile-toggle");
  await toggle.click();
  if (options.region) await page.locator("#store-region").selectOption(options.region);
  if (options.ui) await page.locator("#ui-language").selectOption(options.ui);
  if (options.product) await page.locator("#product-language").selectOption(options.product);
  await toggle.click();
}

test("first visit requires a store before loading any profiles and remembers the last choice", async (t) => {
  const { page, requests, reads, writes, errors } = await openStore(t, 320, "ja-JP");
  await page.goto(base);
  const dialog = page.getByRole("dialog");
  const language = dialog.getByRole("combobox");
  assert.equal(await language.inputValue(), "ja");
  assert.equal(await dialog.getAttribute("lang"), "ja");
  assert.equal(await dialog.getByRole("button").count(), 2);
  await dialog.getByRole("button", { name: "グローバル版" }).waitFor();
  await dialog.getByText("日本 JPY・米国 USD").waitFor();
  await page.keyboard.press("Escape");
  assert.ok(await dialog.isVisible());
  assert.ok(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth));
  await language.selectOption("zh-TW");
  await dialog.getByRole("button", { name: "繁中服" }).waitFor();
  await language.selectOption("en");
  await dialog.getByText("Japan (JPY) · US (USD)").waitFor();
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  assert.equal([...requests].some((url) => url.includes("finalfantasyxiv.com")), false);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  await dialog.getByRole("button", { name: "Global" }).click();
  await page.getByRole("switch", { name: "Compare prices" }).waitFor();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  assert.equal(await page.locator("header time").getAttribute("datetime"), data.jp.crawledAt);
  await page.locator("#profile-toggle").click();
  assert.equal(await page.locator("#store-region").inputValue(), "jp");
  assert.equal(await page.locator("#ui-language").inputValue(), "en");
  assert.equal(await page.locator("#product-language").inputValue(), "ja");
  assert.equal(await page.locator("article h3").first().innerText(), data.jp.items[0].name);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-product-language")), null);
  await page.locator("#store-region").selectOption("us");
  assert.equal(await page.locator("#product-language").inputValue(), "en");
  assert.equal(await page.locator("article h3").first().innerText(), data.us.items[0].name);
  await page.locator("#product-language").selectOption("ja");
  await page.locator("#store-region").selectOption("jp");
  await page.locator("#store-region").selectOption("us");
  assert.equal(await page.locator("#product-language").inputValue(), "ja");
  await page.reload();
  await page.getByRole("switch", { name: "Compare prices" }).waitFor();
  assert.equal(await dialog.count(), 0);
  const item = data.us.items[0];
  assert.equal(await page.locator("article h3").first().innerText(), data.jp.items.find((p) => p.id === item.id)?.name ?? item.name);
  assert.equal(await page.locator("article a").first().getAttribute("href"), item.detailUrl);
  await switchStore(page, "tc");
  await page.reload();
  await page.locator("#profile-toggle:not([inert] *)").click();
  assert.equal(await dialog.count(), 0);
  assert.equal(await page.locator("header time").getAttribute("datetime"), tc.crawledAt);
  assert.equal(await page.locator("select").count(), 0);
  assert.equal(await page.locator("#profile-panel [aria-pressed=true]").innerText(), "繁中服");
  assert.equal(page.url(), base + "/");
  assert.equal(existsSync("out/global/index.html"), false);
  assert.deepEqual([...errors, ...reads, ...writes], []);
});

test("an English welcome can open Taiwan without changing its language or creating Global data", async (t) => {
  const { page, errors } = await openStore(t, 1264, "en-US");
  await page.goto(base);
  const dialog = page.getByRole("dialog");
  assert.equal(await dialog.getByRole("combobox").inputValue(), "en");
  await dialog.getByRole("button", { name: "Taiwan" }).press("Enter");
  await page.waitForFunction(() => localStorage.getItem("ffxiv-tc-profiles") !== null);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-store")), "tc");
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("ffxiv-global"))), false);
  await page.getByRole("switch", { name: "只看願望清單" }).waitFor();
  assert.deepEqual(errors, []);
});

test("the choice still works for this visit when browser storage is blocked", async (t) => {
  const { page, errors, reads, writes } = await openStore(t);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Blocked", "SecurityError"); } });
  });
  await page.goto(base);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").selectOption("ja");
  await dialog.getByRole("button", { name: "グローバル版" }).click();
  await page.getByText("未保存", { exact: true }).waitFor();
  await switchStore(page, "tc");
  await page.getByText("僅暫存於本頁", { exact: true }).waitFor();
  assert.deepEqual([...errors, ...reads, ...writes], []);
});

test("TC opens an existing multi-character save without fetching Global assets or changing its data", async (t) => {
  const { page, requests, remote, reads, writes, errors } = await openStore(t);
  const [owned, wished, other] = tc.items;
  const current = { id: "Player01", name: "繁中光戰", purchased: [owned.id], wishlist: [wished.id], updatedAt: 10 };
  const legacy = { ...current, id: "Player02", name: "舊".repeat(55), wishlist: [other.id] };
  const saved = JSON.stringify({ version: 1, activeProfileId: current.id, profiles: [legacy, current] });
  const cloud = "/profiles/" + current.id;
  remote.set(cloud, current);
  await page.addInitScript(({ raw, key }) => {
    localStorage.setItem("ffxiv-tc-profiles", raw);
    localStorage.setItem(key, "bad groups");
    localStorage.setItem("ffxiv-global-language", "ja");
    localStorage.setItem("ffxiv-global-profiles", "unreadable");
    localStorage.setItem("ffxiv-tc-purchased", '["old"]');
  }, { raw: saved, key: accountGroupsKey });
  await page.goto(base);
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.equal(await page.title(), "FFXIV 水晶商城清單");
  assert.equal(await page.locator("main > :first-child input").getAttribute("placeholder"), "搜尋商品名稱…");
  assert.equal(await page.locator("main [role=switch]").count(), 2);
  assert.equal(await page.getByRole("group", { name: "適用範圍" }).count(), 0);
  assert.equal(await page.locator('a[href*="/global/"], select').count(), 0);
  const cards = page.locator("article");
  assert.deepEqual(await cards.locator("h3").allTextContents(), tc.items.map((item) => item.name));
  await cards.first().getByLabel(/^取消已購買/).waitFor();
  assert.equal(await cards.first().locator("a").getAttribute("href"), owned.detailUrl);
  const header = page.locator("header");
  assert.ok((await header.textContent())?.includes("願望 1 件" + wished.price.toLocaleString("en-US") + "水晶"));
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await cards.getByLabel(/^移出願望清單/).waitFor();
  assert.equal(await cards.locator("h3").innerText(), wished.name);
  const search = page.getByLabel("搜尋商品名稱", { exact: true });
  await search.fill("no-such-TC-item-000");
  await page.getByRole("button", { name: "清除所有篩選" }).click();
  assert.equal(await cards.count(), tc.items.length);
  assert.ok(await page.locator("main p").evaluate((node) => node === document.activeElement));
  const selector = header.locator("#profile-toggle");
  assert.equal(await page.getByRole("dialog").count(), 0);
  await selector.click();
  await header.getByRole("button", { name: "國際服", exact: true }).focus();
  await page.keyboard.press("Escape");
  assert.ok(await selector.evaluate((node) => node === document.activeElement));
  assert.equal(await selector.getAttribute("aria-expanded"), "false");
  const panel = page.locator("#profile-panel");
  await page.locator("#profile-toggle").click();
  assert.equal(await panel.locator("details").count(), 0);
  assert.equal(await panel.locator("code").innerText(), current.id);
  await panel.getByLabel("分享碼").fill("G-" + current.id);
  assert.ok(await panel.getByRole("button", { name: "匯入", exact: true }).isDisabled());
  await panel.getByText(legacy.name).click();
  await panel.getByText(/將名稱改為/).waitFor();
  assert.equal(await panel.locator("code").count(), 0);
  const downloading = page.waitForEvent("download");
  await panel.getByText("匯出 JSON").click();
  const download = await downloading;
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), "utf8")), legacy);
  await panel.getByText(current.name, { exact: true }).click();
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), saved);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-purchased")), '["old"]');
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), "unreadable");
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), accountGroupsKey), "bad groups");
  assert.deepEqual(reads, [cloud, cloud]);
  assert.deepEqual(writes, []);
  for (const url of requests) {
    assert.doesNotMatch(url, /\/global\/|finalfantasyxiv\.com/);
    const { pathname } = new URL(url);
    if (pathname.endsWith(".js")) {
      const script = readFileSync(join("out", pathname));
      for (const marker of ["onlinestore-img.finalfantasyxiv.com", "ffxiv-global-language",
        accountGroupsKey, accountsKey, "/global/shared/", "/global/accounts", "invalid-rate"]) {
        assert.equal(script.includes(marker), false, `Unexpected Global content in TC script: ${marker}`);
      }
    }
  }
  assert.deepEqual(errors, []);
});

test("TC preserves blank names and keyboard focus when a rename is cancelled", async (t) => {
  const { page, remote, writes, errors } = await openStore(t, 1264);
  const blank = { id: "Player01", name: "　 ", purchased: [tc.items[0].id], wishlist: [], updatedAt: 10 };
  const other = { ...blank, id: "Player02", name: "光戰" };
  const raw = JSON.stringify({ version: 1, activeProfileId: blank.id, profiles: [blank, other] });
  remote.set("/profiles/" + blank.id, blank);
  await page.addInitScript((save) => localStorage.setItem("ffxiv-tc-profiles", save), raw);
  await page.goto(base);
  await page.getByText("已同步", { exact: true }).waitFor();
  const toggle = page.locator("#profile-toggle");
  const panel = page.locator("#profile-panel");
  assert.equal(await toggle.innerText(), "繁中服\n未命名角色");
  assert.equal(await toggle.getAttribute("aria-controls"), null);

  // At the sticky breakpoint the header is already visible partway down the catalog.
  await page.evaluate(() => window.scrollTo(0, 650));
  await toggle.focus();
  await page.keyboard.press("Enter");
  assert.equal(await toggle.getAttribute("aria-controls"), "profile-panel");
  assert.equal(await page.evaluate(() => window.scrollY), 650);
  const rename = panel.getByRole("button", { name: "重新命名：未命名角色" });
  await panel.getByRole("button", { name: "刪除：未命名角色" }).waitFor();
  await rename.click();
  const input = panel.getByLabel("新的角色名稱");
  assert.equal(await input.inputValue(), blank.name);
  await input.fill("取消這次改名");
  for (const key of ["Enter", "Escape"]) {
    await input.dispatchEvent("keydown", { key, isComposing: true });
    assert.ok(await input.isVisible());
  }
  await input.press("Escape");
  await panel.waitFor({ state: "detached" });
  assert.ok(await toggle.evaluate((el) => document.activeElement === el));
  assert.equal(await toggle.getAttribute("aria-controls"), null);
  assert.equal(await page.evaluate(() => window.scrollY), 650);

  await toggle.press("Enter");
  await rename.waitFor();
  await toggle.press("Shift+Tab");
  await panel.waitFor({ state: "detached" });
  await toggle.click();
  await panel.getByLabel("分享碼").focus();
  await page.getByLabel("搜尋商品名稱", { exact: true }).focus();
  await panel.waitFor({ state: "detached" });
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), raw);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

test("TC legacy lists keep their item IDs through filtered card edits, sync and reload", async (t) => {
  const { page, reads, writes, errors } = await openStore(t);
  const [owned, wished, next] = tc.items;
  const legacy = {
    "ffxiv-tc-purchased": JSON.stringify([owned.id, "delisted"]),
    "ffxiv-tc-wishlist": JSON.stringify([wished.id]),
  };
  await page.addInitScript((lists) => {
    if (!localStorage.getItem("ffxiv-tc-profiles")) {
      for (const [key, value] of Object.entries(lists)) localStorage.setItem(key, value);
    }
  }, legacy);
  await page.clock.install();
  await page.goto(base);
  await page.getByText("我的角色", { exact: true }).waitFor();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("ffxiv-tc-profiles")!));
  const original: Profile = (await saved()).profiles[0];
  assert.match(original.id, /^[A-Za-z0-9]{8}$/);
  assert.deepEqual(original.purchased, [owned.id, "delisted"]);
  assert.deepEqual(original.wishlist, [wished.id]);
  await page.clock.fastForward(2100);
  assert.equal(writes.length, 0);

  await page.getByRole("switch", { name: "隱藏已購買" }).click();
  const first = page.locator("article").first();
  await first.getByLabel("標記已購買：" + wished.name, { exact: true }).click();
  await first.getByLabel("加入願望清單：" + next.name, { exact: true }).click();
  await page.clock.fastForward(2100);
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  const edited = {
    ...original, updatedAt: writes[0].updatedAt,
    purchased: [...original.purchased, wished.id], wishlist: [wished.id, next.id],
  };
  assert.deepEqual(writes[0], edited);
  await page.reload();
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.deepEqual(await saved(), { version: 1, activeProfileId: original.id, profiles: [edited] });
  for (const [key, value] of Object.entries(legacy)) {
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), value);
  }
  assert.deepEqual(reads, Array(2).fill("/profiles/" + original.id));
  assert.deepEqual(errors, []);
});

test("TC imports an old backup, accepts an eight-character code and saves in the original format", async (t) => {
  const { page, remote, writes, errors } = await openStore(t, 1264);
  const backup = { id: "Player01", name: "光戰", purchased: [], wishlist: [tc.items[0].id], updatedAt: 10 };
  const other = { ...backup, id: "Player02", name: "小光", wishlist: [] };
  remote.set("/profiles/" + backup.id, backup);
  remote.set("/profiles/" + other.id, other);
  await page.goto(base);
  await page.getByRole("dialog").getByRole("button", { name: "繁中服" }).click();
  await page.waitForFunction(() => localStorage.getItem("ffxiv-tc-profiles") !== null);
  const menu = page.locator("#profile-toggle");
  const panel = page.locator("#profile-panel");
  await menu.click();
  await panel.locator("input[type=file]").setInputFiles({
    name: "profile.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)),
  });
  await panel.getByText(backup.id, { exact: true }).waitFor();
  await panel.getByLabel("分享碼").fill(other.id);
  await panel.getByRole("button", { name: "匯入", exact: true }).click();
  await panel.getByText(other.id, { exact: true }).waitFor();
  await menu.click();
  await page.locator("article").first().getByLabel(/^標記已購買/).click();
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.equal(writes.length, 1);
  const edited = { ...other, updatedAt: writes[0].updatedAt, purchased: [tc.items[0].id] };
  assert.deepEqual(remote.get("/profiles/" + other.id), edited);
  await page.reload();
  await page.getByText("已同步", { exact: true }).waitFor();
  await page.locator("article").first().getByLabel(/^取消已購買/).waitFor();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("ffxiv-tc-profiles")!)), {
    version: 1, activeProfileId: other.id, profiles: [backup, edited],
  });
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), null);
  assert.deepEqual(errors, []);
});

test("switching stores flushes pending edits to separate APIs and retains Global region filters", async (t) => {
  const { page, remote, writes, errors } = await openStore(t);
  const jp = data.jp.items.find((j) => data.us.items.some((u) => u.id === j.id))!;
  const us = data.us.items.find((u) => u.id === jp.id)!;
  const cards = page.locator("article");
  const readTc = () => page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles"));
  await page.goto(base);
  await page.getByRole("dialog").getByRole("button", { name: "繁中服" }).click();
  await page.waitForFunction(() => localStorage.getItem("ffxiv-tc-profiles") !== null);
  await cards.first().getByLabel(/^標記已購買/).click();
  const tcSave = await readTc();
  assert.ok(tcSave);
  const profile = JSON.parse(tcSave).profiles[0];
  assert.deepEqual(profile.purchased, [tc.items[0].id]);
  // Leave before the two-second debounce expires.
  await switchStore(page, "global");
  const jpCard = cards.filter({ has: page.locator(`a[href="${jp.detailUrl}"]`) });
  await jpCard.getByLabel(/^加入願望清單/).click();
  await jpCard.getByLabel(/^標記已購買/).click();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  assert.equal(await cards.count(), 1);
  assert.ok((await page.locator("header").textContent())?.includes(jp.price.toLocaleString("en-US") + "JPY"));
  await page.locator("#profile-toggle").click();
  const nav = page.getByRole("group", { name: "商城版本" });
  assert.equal(await nav.getByRole("button", { pressed: true }).innerText(), "國際服");
  assert.ok(await nav.evaluate((node) => node.scrollWidth <= node.clientWidth));
  const backgrounds = await nav.getByRole("button").evaluateAll((buttons) =>
    buttons.map((button) => getComputedStyle(button).backgroundColor));
  assert.equal(backgrounds.length, 2);
  assert.notEqual(backgrounds[0], backgrounds[1]);
  await page.locator("#store-region").selectOption("us");
  await page.locator("#profile-toggle").click();
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator("a").getAttribute("href"), us.detailUrl);
  assert.equal(await cards.locator("img").getAttribute("src"), us.imageUrl);
  assert.equal(await cards.locator("h3").textContent(), us.name);
  assert.ok((await page.locator("header").textContent())?.includes((us.price / 100).toFixed(2) + "USD"));
  await switchStore(page, "tc");
  await page.locator('article h3:not([lang])').first().waitFor();
  await switchStore(page, "global");
  await page.locator("#profile-toggle").getByText("國際服 · 美區").waitFor();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await cards.getByLabel(/^取消已購買/).waitFor();
  assert.equal(await cards.count(), 1);
  assert.equal(await readTc(), tcSave);
  assert.equal(writes.length, 2);
  assert.deepEqual(remote.get(`/profiles/${profile.id}`), profile);
  const global = writes.find((p) => p.store === "global")!;
  assert.deepEqual(global.purchased, [jp.id]);
  assert.deepEqual(global.wishlist, [jp.id]);
  assert.deepEqual(remote.get(`/global/profiles/${global.id}`), global);
  assert.deepEqual(errors, []);
});

test("a migrated Global list stays local until enabled, then works through a Global code", async (t) => {
  const { page, reads, writes, errors, remote } = await openStore(t, 1264);
  const legacy = { purchased: [data.jp.items[0].id], wishlist: [data.jp.items[1].id] };
  await page.addInitScript((list) => localStorage.setItem("ffxiv-global-list-v1", JSON.stringify(list)), legacy);
  await page.goto(base);
  await page.getByText("僅存本機", { exact: true }).waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0);
  const panel = page.locator("#profile-panel");
  const menu = page.locator("#profile-toggle");
  await menu.click();
  assert.equal(await panel.locator("code").count(), 0);
  await panel.getByLabel("分享碼").fill("Twin0001");
  assert.ok(await panel.getByRole("button", { name: "匯入", exact: true }).isDisabled());
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  await panel.getByText("啟用雲端同步").click();
  await page.getByText("已同步", { exact: true }).waitFor();
  const code = await panel.locator("code").innerText();
  assert.match(code, /^G-[A-Za-z0-9]{8}$/);
  const synced = remote.get(`/global/profiles/${code.slice(2)}`)!;
  assert.deepEqual(synced.purchased, legacy.purchased);
  assert.deepEqual(synced.wishlist, legacy.wishlist);
  assert.equal(synced.store, "global");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("ffxiv-global-list-v1")!)), legacy);

  await panel.getByText("+ 新增角色").click();
  await panel.getByLabel("角色名稱", { exact: true }).fill("另一個角色");
  await panel.getByRole("button", { name: "新增", exact: true }).click();
  assert.ok((await page.locator("header").textContent())?.includes("願望 0 件"));
  await panel.getByLabel("分享碼").fill(code);
  await panel.getByRole("button", { name: "匯入", exact: true }).click();
  await panel.getByText(code, { exact: true }).waitFor();
  assert.ok((await page.locator("header").textContent())?.includes("願望 1 件"));
  const file = { name: "wrong.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
    id: "Wrong001", name: "繁中服舊檔", purchased: [], wishlist: [], updatedAt: 1,
  })) };
  await panel.locator("input[type=file]").setInputFiles(file);
  await panel.getByText("請選擇格式正確的國際服角色檔案").waitFor();
  assert.equal(await panel.locator("code").innerText(), code);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  assert.deepEqual(errors, []);
});

test("the delivery filter follows the Global market, language and reset controls", async (t) => {
  const { page, errors, writes } = await openStore(t, 320);
  await visitGlobal(page, "jp");
  await page.waitForFunction(() => localStorage.getItem("ffxiv-global-profiles") !== null);
  const scope = page.getByRole("group", { name: "適用範圍" });
  const cards = page.locator("article");
  const count = (region: "jp" | "us", delivery: string) =>
    data[region].items.filter((p) => p.delivery === delivery).length;
  await scope.getByRole("button", { name: "服務帳號共用" }).click();
  assert.equal(await cards.count(), count("jp", "account"));
  await settings(page, { region: "us" });
  assert.equal(await cards.count(), count("us", "account"));
  await settings(page, { ui: "ja" });
  const japanese = page.getByRole("group", { name: "配布対象" });
  assert.equal(await japanese.getByRole("button", { name: "アカウント共通" }).getAttribute("aria-pressed"), "true");
  assert.ok(await japanese.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await japanese.getByRole("button", { name: "キャラクター別" }).click();
  assert.equal(await cards.count(), count("us", "character"));
  await settings(page, { ui: "en" });
  const english = page.getByRole("group", { name: "Delivery scope" });
  assert.equal(await english.getByRole("button", { name: "Per character" }).getAttribute("aria-pressed"), "true");
  await page.getByRole("textbox").fill("no-such-item-00000");
  await page.getByRole("button", { name: "Clear filters" }).click();
  assert.equal(await english.getByRole("button", { name: "All" }).getAttribute("aria-pressed"), "true");
  assert.equal(await cards.count(), data.us.items.length);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

test("Global groups share ownership locally, preserve backups and keep purchase edits with the buyer", async (t) => {
  const { page, remote, writes, errors } = await openStore(t);
  const ride = data.jp.items.find((p) => p.delivery === "account" &&
    data.us.items.some((other) => other.id === p.id && other.delivery === "account"))!;
  const single = data.jp.items.find((p) => p.delivery === "character")!;
  const buyer: Profile = { id: "Owner001", name: "小光", store: "global",
    purchased: [ride.id, single.id], wishlist: [single.id], updatedAt: 10 };
  const alt: Profile = { ...buyer, id: "Other002", name: "小月", purchased: [], wishlist: [ride.id] };
  for (const p of [buyer, alt]) remote.set("/global/profiles/" + p.id, p);
  const saved = JSON.stringify({ version: 1, activeProfileId: alt.id, profiles: [buyer, alt] });
  await page.addInitScript((raw) => {
    if (!localStorage.getItem("ffxiv-global-profiles")) localStorage.setItem("ffxiv-global-profiles", raw);
  }, saved);
  await visitGlobal(page, "jp");
  const synced = page.getByText("已同步", { exact: true });
  await synced.waitFor();
  const menu = page.locator("#profile-toggle");
  const panel = page.locator("#profile-panel");
  const rideCard = page.locator("article").filter({ has: page.locator(`a[href="${ride.detailUrl}"]`) });
  const singleCard = page.locator("article").filter({ has: page.locator(`a[href="${single.detailUrl}"]`) });
  const inherited = rideCard.getByText("由「小光」共用");
  const groups = () => page.evaluate((key) => localStorage.getItem(key), accountGroupsKey);
  const profiles = () => page.evaluate(() => localStorage.getItem("ffxiv-global-profiles"));
  await rideCard.getByLabel(/^標記已購買/).waitFor();
  assert.equal(await groups(), null);
  await menu.click();
  await panel.locator("summary").click();
  await panel.getByRole("checkbox", { name: buyer.name }).check();
  await inherited.waitFor();
  assert.ok((await page.locator("header").textContent())?.includes("1/ " + data.jp.items.length + "已購買"));
  assert.ok(await panel.getByText("+ 新增角色").evaluate((el) => el.getBoundingClientRect().height >= 44));
  assert.ok(await rideCard.getByRole("button", { name: /由「小光」共用/ }).isDisabled());
  await singleCard.getByLabel(/^標記已購買/).waitFor();
  await singleCard.getByLabel(/^加入願望清單/).waitFor();
  await rideCard.getByLabel(/^移出願望清單/).waitFor();
  assert.deepEqual(JSON.parse((await groups())!).groups, [[alt.id, buyer.id]]);
  assert.equal(await profiles(), saved);
  const downloading = page.waitForEvent("download");
  await panel.getByText("匯出 JSON").click();
  const download = await downloading;
  assert.deepEqual(JSON.parse(readFileSync(await download.path(), "utf8")), alt);
  await menu.click();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  assert.equal(await page.locator("article").count(), 1);
  await settings(page, { region: "us" });
  await page.locator("article").getByText("由「小光」共用").waitFor();
  await page.getByRole("switch", { name: "跨區比價" }).click();
  assert.equal(await page.locator("article a").count(), 2);
  await page.getByRole("switch", { name: "隱藏已購買" }).click();
  assert.equal(await page.locator("article").count(), 0);
  await settings(page, { region: "jp" });
  await page.reload();
  await synced.waitFor();
  await inherited.waitFor();
  await menu.click();
  await panel.locator("summary").click();
  await panel.getByRole("button", { name: "解除群組" }).click();
  await rideCard.getByLabel(/^標記已購買/).waitFor();
  assert.equal(await groups(), null);
  assert.ok((await page.locator("header").textContent())?.includes("0/ " + data.jp.items.length + "已購買"));
  assert.equal(await profiles(), saved);
  await panel.getByRole("checkbox", { name: buyer.name }).check();
  assert.equal(writes.length, 0);
  await panel.getByRole("button", { name: buyer.name, exact: true }).click();
  await synced.waitFor();
  await menu.click();
  await rideCard.getByLabel(/^取消已購買/).click();
  await synced.waitFor();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0], { ...buyer, purchased: [single.id], updatedAt: writes[0].updatedAt });
  await menu.click();
  await panel.getByRole("button", { name: alt.name, exact: true }).click();
  await synced.waitFor();
  await rideCard.getByLabel(/^標記已購買/).waitFor();
  assert.deepEqual(JSON.parse((await profiles())!).profiles[1], alt);
  page.once("dialog", (dialog) => dialog.accept());
  await panel.getByLabel("刪除：" + buyer.name).click();
  assert.equal(await groups(), null);
  assert.equal(writes.length, 1);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  assert.deepEqual(errors, []);
});

test("group settings react to other tabs and protect unavailable or malformed local data", async (t) => {
  const { page, remote, writes, errors } = await openStore(t, 1264);
  const item = data.jp.items.find((p) => p.delivery === "account")!;
  const profiles: Profile[] = ["Alice", "Bob", "Carol"].map((name, i) => ({
    id: "Player0" + i, name, store: "global", updatedAt: 10,
    purchased: i === 1 ? [item.id] : [], wishlist: [],
  }));
  for (const p of profiles) remote.set("/global/profiles/" + p.id, p);
  const saved = JSON.stringify({ version: 1, activeProfileId: profiles[0].id, profiles });
  await page.addInitScript(({ saved, key }) => {
    localStorage.setItem("ffxiv-global-profiles", saved);
    localStorage.setItem("ffxiv-global-language", "en");
    localStorage.setItem(key, "broken");
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException("Failed to save groups", "QuotaExceededError");
      set.call(this, name, value);
    };
  }, { saved, key: accountGroupsKey });
  await visitGlobal(page, "jp");
  await page.getByText("Synced", { exact: true }).waitFor();
  await page.locator("#profile-toggle").click();
  const panel = page.locator("#profile-panel");
  await panel.getByText(/Could not read groups/).waitFor();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), accountGroupsKey), "broken");

  const other = await page.context().newPage();
  await other.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: "<title>Storage</title>" }));
  await other.goto(base);
  const setGroups = (groups: string[][]) => other.evaluate(({ key, groups }) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, groups }));
  }, { key: accountGroupsKey, groups });
  await setGroups([[profiles[1].id, profiles[2].id]]);
  await panel.locator("summary").click();
  const bob = panel.getByRole("checkbox", { name: /Bob/ });
  await bob.waitFor();
  assert.ok(await bob.isDisabled());
  await setGroups([[profiles[0].id, profiles[1].id]]);
  const shared = page.getByText("Shared by Bob", { exact: true });
  await shared.waitFor();
  assert.ok(await bob.isChecked());

  await panel.getByRole("checkbox", { name: /Carol/ }).click();
  await panel.getByText(/Group changes were not saved/).waitFor();
  assert.equal(await panel.getByRole("checkbox", { name: /Carol/ }).isChecked(), false);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  await setGroups([]);
  await shared.waitFor({ state: "detached" });
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

test("every Global card keeps the selected market's prices and links in all three languages", async (t) => {
  const { page, requests, reads, writes, errors } = await openStore(t, 1264);
  await visitGlobal(page, "jp");
  await page.waitForFunction(() => localStorage.getItem("ffxiv-global-profiles") !== null);
  await page.locator("#profile-toggle").click();
  assert.equal(await page.locator("#ui-language").inputValue(), "zh-TW");
  const select = page.locator("#product-language");
  assert.equal(await select.inputValue(), "ja");
  const names = {
    "zh-TW": traditionalNames,
    ja: new Map(data.jp.items.map((p) => [p.id, p.name])),
    en: new Map(data.us.items.map((p) => [p.id, p.name])),
  };
  const tags = { "zh-TW": "zh-TW", ja: "ja-jp", en: "en-us" };
  for (const region of ["jp", "us"] as const) {
    if (region === "us") await page.locator("#store-region").selectOption(region);
    assert.equal(await page.locator("#store-region").inputValue(), region);
    const catalog = data[region];
    const format = (amount: number) => region === "jp" ? amount.toLocaleString("en-US") :
      (amount / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const language of ["zh-TW", "ja", "en"] as const) {
      await select.selectOption(language);
      assert.equal(await page.locator("#ui-language").inputValue(), "zh-TW");
      const rows = await page.locator("article").evaluateAll((cards) => cards.map((card) => {
        const label = card.querySelector("h3")!;
        const price = label.nextElementSibling!;
        return [label.textContent, label.lang, card.querySelector("img")!.alt, card.querySelector("a")!.href,
          price.querySelector("span")!.textContent, price.querySelector("span + span")!.textContent,
          price.querySelector("s")?.textContent ?? null];
      }));
      assert.equal(rows.length, catalog.items.length);
      for (const [index, item] of catalog.items.entries()) {
        const name = names[language].get(item.id);
        assert.deepEqual(rows[index], [name ?? item.name, name ? tags[language] : catalog.market.lang,
          name ?? item.name, item.detailUrl, format(item.price), catalog.market.currency,
          item.price === item.regularPrice ? null : format(item.regularPrice)], [region, language, item.id].join(" "));
      }
    }
  }
  // The same static Taiwan shell handles both stores. The mounted Global
  // catalog must use only Global images and links, with no runtime data fetch.
  assert.equal(await page.locator('article img[src*="ffxiv.com.tw"], article a[href*="ffxiv.com.tw"]').count(), 0);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  for (const url of requests) assert.doesNotMatch(url, /product-mapping|items\.json|global\.json/);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

// Run the actual API handler with the same in-memory KV across independent
// browsers. Load it through tsx so the web build needs no Worker type packages.
function cloudService(profiles: Profile[], options: {
  dropCreateResponse?: boolean;
  allow?: (key: string) => boolean;
} = {}) {
  const values = new Map(profiles.map((p) => [
    (p.store === "global" ? "global:profile:" : "profile:") + p.id, JSON.stringify(p),
  ]));
  const env = {
    GLOBAL_LIMITER: { limit: async ({ key }: { key: string }) => ({ success: options.allow?.(key) ?? true }) },
    TCSTORE: {
      get: async (key: string) => values.get(key) ?? null,
      put: async (key: string, value: string) => values.set(key, value),
      delete: async (key: string) => values.delete(key),
    },
  };
  const worker: { fetch(request: Request, bindings: typeof env): Promise<Response> } =
    createRequire(join(process.cwd(), "worker/package.json"))("./src/index.ts").default;
  return async (t: TestContext, width: number) => {
    const { page, errors } = await openStore(t, width);
    const requests: string[] = [];
    await page.route(/\/profiles\/|\/global\/(accounts$|shared\/)/, async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const request = new Request("https://worker.test" + path, {
        method: req.method(), body: req.postData(), headers: { "Content-Type": "application/json" },
      });
      const response = await worker.fetch(request, env);
      const body = await response.text();
      requests.push([path, req.postData(), body].join(" "));
      if (options.dropCreateResponse && req.method() === "POST" && req.postDataJSON().action === "create") {
        return route.abort();
      }
      const headers = { ...Object.fromEntries(response.headers), "access-control-allow-origin": base };
      await route.fulfill({ status: response.status, headers, body });
    });
    const menu = page.locator("#profile-toggle");
    const panel = page.locator("#profile-panel");
    const details = panel.locator("summary");
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("ffxiv-global-profiles")!));
    return { page, errors, requests, menu, panel, details, saved };
  };
}

test("TC retains the old save and API after managing a Global account with the same character ID", async (t) => {
  const id = "Twin0001";
  const character: Profile = { id, name: "繁中光戰", purchased: [tc.items[1].id], wishlist: [tc.items[2].id], updatedAt: 1 };
  const other = { ...character, id: "Twin0002", name: "另一位光戰" };
  const alt: Profile = { id, name: "國際光戰", store: "global", purchased: [], wishlist: [], updatedAt: 2 };
  const buyer = { ...alt, id: "Global01", name: "小光", purchased: [data.jp.items.find((p) => p.delivery === "account")!.id] };
  const device = cloudService([character, alt, buyer]);
  const { page, menu, panel, details, requests, errors } = await device(t, 390);
  const tcRaw = JSON.stringify({ version: 1, activeProfileId: id, profiles: [character, other] });
  const globalRaw = JSON.stringify({ version: 1, activeProfileId: id, profiles: [alt, buyer] });
  await page.addInitScript(({ tcRaw, globalRaw }) => {
    if (localStorage.getItem("ffxiv-tc-profiles")) return;
    localStorage.setItem("ffxiv-tc-profiles", tcRaw);
    localStorage.setItem("ffxiv-global-profiles", globalRaw);
  }, { tcRaw, globalRaw });
  await page.clock.install();
  await visitGlobal(page, "jp");
  const synced = page.getByText("已同步", { exact: true });
  await synced.waitFor();
  await menu.click();
  await details.click();
  await panel.getByRole("checkbox", { name: buyer.name }).check();
  await panel.getByText("啟用群組同步").click();
  await panel.getByText("解散雲端群組").waitFor();
  await page.locator("article").getByText("由「同帳號角色」共用", { exact: true }).waitFor();
  const accounts = () => page.evaluate((key) => localStorage.getItem(key), accountsKey);
  const managed = await accounts();
  assert.ok(managed);
  const adminCode = JSON.parse(managed).accounts[0].code;
  const readTc = () => page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles"));
  assert.equal(await readTc(), tcRaw);
  assert.ok(requests.every((entry) => entry.startsWith("/global/")));

  await menu.click();
  const start = requests.length;
  await switchStore(page, "tc");
  await page.waitForURL(base + "/");
  await synced.waitFor();
  await page.clock.fastForward(180_000);
  assert.equal(await readTc(), tcRaw);
  assert.equal(requests.length - start, 1);
  assert.ok(requests[start].startsWith("/profiles/" + id + " "));
  await menu.click();
  assert.equal(await details.count(), 0);
  assert.equal(await panel.locator("code").innerText(), id);
  for (const invalid of ["G-" + id, adminCode]) {
    await panel.getByLabel("分享碼", { exact: true }).fill(invalid);
    assert.ok(await panel.getByRole("button", { name: "匯入", exact: true }).isDisabled());
  }
  await menu.click();
  await page.locator("article").first().getByLabel(/^標記已購買/).click();
  await page.clock.fastForward(2100);
  await synced.waitFor();
  const edited = JSON.parse((await readTc())!).profiles[0];
  assert.deepEqual(edited, { ...character, updatedAt: edited.updatedAt, purchased: [...character.purchased, tc.items[0].id] });
  assert.deepEqual(JSON.parse((await readTc())!), { version: 1, activeProfileId: id, profiles: [edited, other] });
  assert.equal(await accounts(), managed);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), globalRaw);
  assert.ok(requests.slice(start).every((entry) => entry.startsWith("/profiles/" + id + " ") &&
    !entry.includes(adminCode) && !entry.includes("global:")));

  // A fresh TC browser can still use the eight-character code and export
  // the untagged backup through the Worker serving both stores.
  const fresh = await device(t, 1264);
  await fresh.page.goto(base);
  await fresh.page.getByRole("dialog").getByRole("button", { name: "繁中服" }).click();
  await fresh.menu.click();
  await fresh.panel.getByLabel("分享碼", { exact: true }).fill(id);
  await fresh.panel.getByRole("button", { name: "匯入", exact: true }).click();
  await fresh.panel.getByText(id, { exact: true }).waitFor();
  const downloading = fresh.page.waitForEvent("download");
  await fresh.panel.getByText("匯出 JSON").click();
  assert.deepEqual(JSON.parse(readFileSync(await (await downloading).path(), "utf8")), edited);
  assert.equal(await fresh.page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.deepEqual([...errors, ...fresh.errors], []);
});

test("an open Global character discovers a new cloud group on another device without focus or reimport", async (t) => {
  const ride = data.jp.items.find((item) => item.delivery === "account")!;
  const buyer: Profile = { id: "Cloud001", name: "小光", store: "global", purchased: [ride.id],
    wishlist: [], updatedAt: 10 };
  const alt: Profile = { ...buyer, id: "Cloud002", name: "小月", purchased: [], wishlist: [ride.id] };
  const device = cloudService([buyer, alt]);
  const desktop = await device(t, 1264);
  const phone = await device(t, 390);
  await desktop.page.addInitScript((raw) => localStorage.setItem("ffxiv-global-profiles", raw),
    JSON.stringify({ version: 1, activeProfileId: buyer.id, profiles: [buyer, alt] }));
  await visitGlobal(desktop.page, "jp");
  await desktop.page.getByText("已同步", { exact: true }).waitFor();
  await desktop.menu.click();
  await desktop.details.click();
  await desktop.panel.getByRole("checkbox", { name: alt.name }).check();

  await phone.page.clock.install({ time: new Date("2026-12-25T00:00:00Z") });
  await visitGlobal(phone.page, "us");
  await phone.menu.click();
  await phone.panel.getByLabel("分享碼", { exact: true }).fill("G-" + alt.id);
  await phone.panel.getByRole("button", { name: "匯入", exact: true }).click();
  await phone.details.click();
  await phone.panel.locator("button:enabled").filter({ hasText: "啟用群組同步" }).waitFor();
  await phone.menu.click();
  const original = await phone.saved();
  const path = "/global/shared/" + alt.id;
  const reads = () => phone.requests.filter((entry) => entry.startsWith(path));
  assert.equal(reads().length, 1);
  await phone.page.clock.pauseAt(new Date("2026-12-25T00:00:15Z"));
  await desktop.panel.getByText("啟用群組同步").click();
  await desktop.panel.getByText("解散雲端群組").waitFor();
  const inherited = phone.page.locator("article").getByText("由「同帳號角色」共用", { exact: true });
  assert.equal(await inherited.count(), 0);
  await phone.page.clock.fastForward(60_000);
  await inherited.waitFor({ timeout: 3000 });
  assert.equal(reads().length, 2);

  desktop.page.once("dialog", (dialog) => dialog.accept());
  await desktop.panel.getByRole("button", { name: /解除連結 小月/ }).click();
  await desktop.panel.getByRole("button", { name: /連結角色 小月/ }).waitFor();
  await phone.page.clock.fastForward(60_000);
  await inherited.waitFor({ state: "detached" });
  await desktop.panel.getByRole("button", { name: /連結角色 小月/ }).click();
  await desktop.panel.getByRole("button", { name: /解除連結 小月/ }).waitFor();
  await phone.page.clock.fastForward(60_000);
  await inherited.waitFor();
  assert.equal(reads().length, 4);
  assert.equal(phone.requests.length, 5); // One G- import, then only shared item reads.
  assert.ok(phone.requests.every((entry) => !entry.includes(buyer.name) && !entry.includes(buyer.id)));
  assert.deepEqual(await phone.saved(), original);
  assert.equal(await phone.page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.deepEqual([...desktop.errors, ...phone.errors], []);
});

test("Global sharing pauses in the background and offline, retries errors and keeps the last good view", async (t) => {
  const { page, remote, writes, errors } = await openStore(t);
  const alt: Profile = { id: "Cloud002", name: "小月", store: "global", purchased: [], wishlist: [], updatedAt: 10 };
  const ride = data.jp.items.find((item) => item.delivery === "account")!;
  const saved = JSON.stringify({ version: 1, activeProfileId: alt.id, profiles: [alt] });
  remote.set("/global/profiles/" + alt.id, alt);
  await page.addInitScript((raw) => localStorage.setItem("ffxiv-global-profiles", raw), saved);
  let reads = 0;
  await page.route("**/global/shared/" + alt.id, (route) => {
    const headers = { "access-control-allow-origin": base };
    reads++;
    if (reads === 3) return route.fulfill({ status: 503, headers, json: {} });
    const linked = reads > 1 && reads < 5;
    return route.fulfill({ headers, json: { linked, purchased: linked ? [ride.id] : [] } });
  });
  await page.clock.install({ time: new Date("2026-12-25T00:00:00Z") });
  await visitGlobal(page, "jp");
  await page.getByText("已同步", { exact: true }).waitFor();
  await page.locator("#profile-toggle").click();
  const panel = page.locator("#profile-panel");
  await panel.locator("summary").click();
  await panel.locator("button:enabled").filter({ hasText: "啟用群組同步" }).waitFor();
  const shared = page.locator("article").getByText("由「同帳號角色」共用", { exact: true });
  const failure = panel.getByText(/無法更新共用商品/);
  await page.clock.pauseAt(new Date("2026-12-25T00:00:15Z"));
  await panel.getByRole("button", { name: "更新共用商品" }).click();
  await shared.waitFor();
  assert.equal(reads, 2);

  const visibility = (visible: boolean) => page.evaluate((shown) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true, value: shown ? "visible" : "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, visible);
  await visibility(false);
  await page.clock.fastForward(180_000);
  assert.equal(reads, 2);
  await visibility(true);
  await failure.waitFor();
  assert.equal(reads, 3);
  assert.ok(await shared.isVisible());
  await page.clock.fastForward(60_000);
  await failure.waitFor({ state: "detached" });
  assert.equal(reads, 4);
  await page.context().setOffline(true);
  await page.waitForFunction(() => !navigator.onLine);
  await page.clock.fastForward(180_000);
  assert.equal(reads, 4);
  await page.context().setOffline(false);
  await shared.waitFor({ state: "detached" });
  assert.equal(reads, 5);
  assert.deepEqual(writes, []);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  assert.deepEqual(errors, []);
});

test("cloud accounts support a private G- import, shared updates, A- management and unlinking", async (t) => {
  const ride = data.jp.items.find((item) => item.delivery === "account")!;
  const single = data.jp.items.find((item) => item.delivery === "character")!;
  const buyer: Profile = { id: "Player01", name: "小光", store: "global", purchased: [ride.id, single.id],
    wishlist: [single.id], updatedAt: 10 };
  const alt: Profile = { ...buyer, id: "Player02", name: "小月", purchased: [], wishlist: [ride.id] };
  const extra: Profile = { ...alt, id: "Player03", name: "小星" };
  const profiles = [buyer, alt, extra];
  const device = cloudService(profiles);
  const a = await device(t, 390);
  const b = await device(t, 1264);
  await a.page.addInitScript((raw) => {
    if (!localStorage.getItem("ffxiv-global-profiles")) localStorage.setItem("ffxiv-global-profiles", raw);
  }, JSON.stringify({ version: 1, activeProfileId: alt.id, profiles }));
  await visitGlobal(a.page, "jp");
  await a.page.getByText("已同步", { exact: true }).waitFor();
  await a.menu.click();
  await a.details.click();
  await a.panel.getByRole("checkbox", { name: buyer.name }).check();
  assert.ok(!a.requests.some((path) => path.includes("/global/accounts")));
  await a.panel.getByText("啟用群組同步").click();
  await a.panel.getByText("顯示管理碼").click();
  const code = await a.panel.locator("details code").innerText();
  assert.match(code, /^A-[A-Za-z0-9]{24}$/);
  assert.equal(await a.page.evaluate((key) => localStorage.getItem(key), accountGroupsKey), null);
  assert.deepEqual((await a.saved()).profiles, profiles);
  assert.ok(await a.panel.evaluate((node) => node.scrollWidth <= node.clientWidth));
  await a.panel.getByRole("button", { name: /連結角色 小星/ }).click();
  await a.panel.getByRole("button", { name: /解除連結 小星/ }).waitFor();
  await a.page.reload();
  await a.page.getByText("已同步", { exact: true }).waitFor();
  await a.menu.click();
  await a.details.click();
  await a.panel.getByText("顯示管理碼").waitFor();
  assert.equal(await a.panel.locator("details code").count(), 0);

  await visitGlobal(b.page, "us");
  await b.menu.click();
  await b.panel.getByLabel("分享碼", { exact: true }).fill("G-" + alt.id);
  await b.panel.getByRole("button", { name: "匯入", exact: true }).click();
  const shared = b.page.locator("article").getByText("由「同帳號角色」共用", { exact: true });
  await shared.waitFor();
  await b.details.click();
  await b.panel.getByText(/已套用帳號共用商品/).waitFor();
  assert.equal(await b.panel.getByText("顯示管理碼").count(), 0);
  assert.equal(await b.page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.deepEqual((await b.saved()).profiles, [alt]);
  assert.ok(b.requests.every((request) => ![code, buyer.name, buyer.id, single.id, extra.id].some((s) => request.includes(s))));
  const downloading = b.page.waitForEvent("download");
  await b.panel.getByText("匯出 JSON").click();
  assert.deepEqual(JSON.parse(readFileSync(await (await downloading).path(), "utf8")), alt);

  // Editing the buyer must change the other device's view even though the
  // recipient's updatedAt, purchases and wishlist are all unchanged.
  await a.panel.getByRole("button", { name: buyer.name, exact: true }).click();
  await a.menu.click();
  const card = a.page.locator("article").filter({ has: a.page.locator(`a[href="${ride.detailUrl}"]`) });
  await card.getByLabel(/^取消已購買/).click();
  await a.page.getByText("已同步", { exact: true }).waitFor();
  await b.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await shared.waitFor({ state: "detached" });
  assert.deepEqual((await b.saved()).profiles, [alt]);
  await card.getByLabel(/^標記已購買/).click();
  await a.page.getByText("已同步", { exact: true }).waitFor();
  await b.panel.getByText("更新共用商品").click();
  await shared.waitFor();

  await b.page.evaluate(() => localStorage.clear());
  await b.page.reload();
  await b.menu.click();
  await b.details.click();
  const input = b.panel.getByLabel("帳號管理碼", { exact: true });
  const open = b.panel.getByText("匯入帳號", { exact: true });
  await input.fill("G-" + alt.id);
  assert.ok(await open.isDisabled());
  await input.fill(code);
  await open.click();
  await b.panel.getByText("顯示管理碼").waitFor();
  assert.deepEqual((await b.saved()).profiles.map((p: Profile) => p.id).sort(), profiles.map((p) => p.id));
  await b.panel.getByRole("button", { name: extra.name, exact: true }).click();
  await shared.waitFor();
  b.page.once("dialog", (dialog) => dialog.accept());
  await b.panel.getByRole("button", { name: /解除連結 小星/ }).click();
  await shared.waitFor({ state: "detached" });
  assert.deepEqual((await b.saved()).profiles.find((p: Profile) => p.id === extra.id), extra);
  await b.panel.getByRole("button", { name: alt.name, exact: true }).click();
  await shared.waitFor();
  b.page.once("dialog", (dialog) => dialog.accept());
  await b.panel.getByText("解散雲端群組").click();
  await shared.waitFor({ state: "detached" });
  assert.equal(await b.page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.deepEqual((await b.saved()).profiles.find((p: Profile) => p.id === alt.id), alt);
  await a.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await a.menu.click();
  await a.details.click();
  await a.panel.getByText(/雲端尚未顯示此角色的連結/).waitFor();
  assert.equal(await a.panel.getByText("解散雲端群組").count(), 0);
  a.page.once("dialog", (dialog) => dialog.accept());
  await a.panel.getByText("忘記本機管理碼").click();
  assert.equal(await a.page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.equal((await a.saved()).profiles.length, 3);
  assert.deepEqual(a.errors, []);
  assert.deepEqual(b.errors, []);
});

test("cloud accounts leave a migrated Global list private, even inside a local group", async (t) => {
  const local: Profile = { id: "Local001", name: "僅限本機", store: "global", purchased: [], wishlist: [], updatedAt: 1 };
  const synced = { ...local, id: "Other001", name: "已上傳" };
  const device = cloudService([synced]);
  const { page, menu, panel, details, requests, errors } = await device(t, 390);
  await page.clock.install();
  await page.addInitScript(({ raw, key, groups }) => {
    localStorage.setItem("ffxiv-global-profiles", raw);
    localStorage.setItem(key, groups);
  }, {
    raw: JSON.stringify({ version: 1, activeProfileId: local.id, profiles: [local, synced], localOnlyId: local.id }),
    key: accountGroupsKey, groups: JSON.stringify({ version: 1, groups: [[local.id, synced.id]] }),
  });
  await visitGlobal(page, "jp");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  await menu.click();
  await details.click();
  assert.ok(await panel.getByText("啟用群組同步").isDisabled());
  assert.equal(await panel.getByText("更新共用商品").count(), 0);
  await page.clock.fastForward(120_000);
  assert.equal(requests.length, 0);
  await panel.getByRole("button", { name: synced.name, exact: true }).click();
  await page.getByText("已同步", { exact: true }).waitFor();
  assert.ok(await panel.getByText("啟用群組同步").isDisabled());
  assert.ok(requests.every((request) => !request.includes(local.id) && !request.includes("/accounts")));
  await page.clock.fastForward(60_000);
  await panel.getByRole("button", { name: local.name, exact: true }).click();
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const before = requests.length;
  await page.clock.fastForward(120_000);
  assert.equal(requests.length, before);
  assert.ok(requests.every((request) => !request.includes(local.id)));
  assert.deepEqual(errors, []);
});

test("a rate-limited Global account can retry without losing the local group or exposing a pending code", async (t) => {
  const ride = data.us.items.find((item) => item.delivery === "account")!;
  const alt: Profile = { id: "Limit001", name: "Alt", store: "global", purchased: [], wishlist: [ride.id], updatedAt: 1 };
  const buyer = { ...alt, id: "Limit002", name: "Buyer", purchased: [ride.id], wishlist: [] };
  const profiles = [alt, buyer];
  let blocked = true;
  const device = cloudService(profiles, {
    allow: (key) => !blocked || !key.startsWith("global:accounts:"),
  });
  const { page, menu, panel, details, saved, requests, errors } = await device(t, 360);
  await page.addInitScript(({ profiles, key }) => {
    localStorage.setItem("ffxiv-global-language", "en");
    localStorage.setItem("ffxiv-global-profiles", JSON.stringify({
      version: 1, activeProfileId: profiles[0].id, profiles,
    }));
    localStorage.setItem(key, JSON.stringify({ version: 1, groups: [profiles.map((p) => p.id)] }));
  }, { profiles, key: accountGroupsKey });
  await visitGlobal(page, "us");
  await page.getByText("Synced", { exact: true }).waitFor();
  await menu.click();
  await details.click();
  const enable = panel.getByRole("button", { name: "Sync this group" });
  const groups = () => page.evaluate((key) => localStorage.getItem(key), accountGroupsKey);
  const initial = await groups();
  assert.ok(initial);
  await enable.click();
  assert.equal(await panel.getByRole("alert").innerText(), "Too many requests. Wait a moment and try again.");
  assert.ok(requests.some((entry) => entry.startsWith("/global/accounts ") && entry.includes("Rate limit exceeded")));
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), accountsKey), null);
  assert.equal(await groups(), initial);
  await page.locator("article").getByText("Shared by Buyer", { exact: true }).waitFor();
  assert.deepEqual((await saved()).profiles, profiles);

  for (const [language, message] of [
    ["ja", "リクエストが多すぎます。しばらく待ってから、もう一度お試しください。"],
    ["zh-TW", "操作過於頻繁，請稍後再試。"],
  ]) {
    await panel.locator("#ui-language").selectOption(language);
    await menu.click();
    await menu.click();
    await details.click();
    assert.equal(await panel.getByRole("alert").innerText(), message);
  }
  blocked = false;
  await panel.getByRole("button", { name: "啟用群組同步" }).click();
  await panel.getByRole("button", { name: "顯示管理碼" }).waitFor();
  await page.locator("article").getByText("由「同帳號角色」共用", { exact: true }).waitFor();
  assert.equal(await panel.getByRole("alert").count(), 0);
  assert.equal(await groups(), null);
  assert.deepEqual((await saved()).profiles, profiles);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  assert.deepEqual(errors, []);
});

test("cloud accounts require local code storage and survive a lost creation response", async (t) => {
  const profile: Profile = { id: "Sample01", name: "測試", store: "global", purchased: [], wishlist: [], updatedAt: 10 };
  const device = cloudService([profile], { dropCreateResponse: true });
  const { page, menu, panel, details, requests, saved, errors } = await device(t, 390);
  await page.addInitScript(({ key, profile }) => {
    if (!localStorage.getItem("ffxiv-global-profiles")) {
      localStorage.setItem("ffxiv-global-profiles", JSON.stringify({
        version: 1, activeProfileId: profile.id, profiles: [profile],
      }));
      localStorage.setItem("block", "yes");
    }
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && localStorage.getItem("block")) throw new DOMException("Storage full", "QuotaExceededError");
      set.call(this, name, value);
    };
  }, { key: accountsKey, profile });
  await visitGlobal(page, "jp");
  await page.getByText("已同步", { exact: true }).waitFor();
  await menu.click();
  await details.click();
  await panel.getByText("啟用群組同步", { exact: true }).click();
  await panel.getByText(/尚未啟用群組同步/).waitFor();
  assert.ok(requests.every((request) => !request.includes("/accounts")));
  await page.evaluate(() => localStorage.removeItem("block"));
  await panel.getByText("啟用群組同步", { exact: true }).click();
  await panel.getByText(/上次啟用時同步中斷/).waitFor();
  const stored = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).accounts[0], accountsKey);
  const pending = await stored();
  assert.equal(pending.pending, true);
  await page.reload();
  await page.getByText("已同步", { exact: true }).waitFor();
  await menu.click();
  await details.click();
  await panel.getByRole("button", { name: "重新匯入所有角色", exact: true }).click();
  await panel.getByText("解散雲端群組").waitFor();
  assert.deepEqual(await stored(), { code: pending.code, members: [profile.id] });
  assert.deepEqual((await saved()).profiles, [profile]);
  assert.deepEqual(errors, []);
});

test("trilingual search keeps the same dye, category, comparison and wishlist across regions", async (t) => {
  const { page, reads, writes, errors } = await openStore(t);
  const id = mapping.D0021_250611000021;
  const jp = data.jp.items.find((item) => item.id === id)!;
  const us = data.us.items.find((item) => item.id === id)!;
  const name = traditionalNames.get(id)!;
  await page.addInitScript((product) => {
    localStorage.setItem("ffxiv-global-list-v1", JSON.stringify({ purchased: [product], wishlist: [product] }));
  }, id);
  await visitGlobal(page, "jp");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const saved = await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles"));
  const search = page.getByRole("textbox");
  await settings(page, { product: "zh-TW" });
  const card = page.locator("article");
  assert.equal(await search.getAttribute("placeholder"), "搜尋繁中、日文或英文品名…");
  await search.fill("幻想藥");
  assert.deepEqual((await card.locator("h3").allTextContents()).sort(), ["幻想藥", "幻想藥3入組", "幻想藥5入組"]);
  await search.fill("特製金屬紅染劑１０入組");
  assert.equal(await card.locator("h3").innerText(), name);
  assert.equal(await card.locator("a").getAttribute("href"), jp.detailUrl);
  await card.getByLabel("取消已購買：" + name).waitFor();
  await card.getByLabel("移出願望清單：" + name).waitFor();
  await page.getByRole("button", { name: /^染劑/ }).click();
  await page.getByRole("button", { name: /^10 入組/ }).click();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await page.getByRole("switch", { name: "跨區比價" }).click();
  assert.deepEqual(await card.locator("h3").allTextContents(), [name, jp.name, us.name]);
  assert.deepEqual(await card.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
    [jp.detailUrl, us.detailUrl]);
  await settings(page, { region: "us" });
  assert.equal(await page.getByRole("button", { name: /^10 入組/ }).getAttribute("aria-pressed"), "true");
  await page.getByRole("switch", { name: "跨區比價" }).click();
  assert.equal(await card.locator("a").getAttribute("href"), us.detailUrl);
  assert.ok((await card.textContent())?.includes("USD"));
  await settings(page, { product: "en" });
  assert.equal(await search.inputValue(), "特製金屬紅染劑１０入組");
  assert.equal(await card.locator("h3").innerText(), us.name);
  await search.fill(jp.name);
  assert.equal(await card.locator("h3").innerText(), us.name);
  await settings(page, { product: "ja" });
  await search.fill(name);
  assert.equal(await card.locator("h3").innerText(), jp.name);
  await search.fill(us.name.toUpperCase());
  await settings(page, { product: "zh-TW" });
  assert.equal(await card.locator("h3").innerText(), name);
  assert.equal(await card.locator("a").getAttribute("href"), us.detailUrl);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles")), null);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

test("Global comparison totals include the entire wishlist across filters and exclude missing quotes", async (t) => {
  const { page, reads, writes, errors } = await openStore(t, 360);
  const wishlist = new Set([...data.jp.items, ...data.us.items].map((item) => item.id));
  wishlist.add("global:999999999"); // Delisted in both markets.
  await page.addInitScript((items) => {
    localStorage.setItem("ffxiv-global-list-v1", JSON.stringify({ purchased: [], wishlist: items }));
  }, [...wishlist]);
  await visitGlobal(page, "us");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const saved = await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles"));
  await page.getByRole("button", { name: "服務帳號共用", exact: true }).click();
  await page.getByRole("switch", { name: "跨區比價" }).click();
  const summary = page.getByRole("region", { name: "願望清單合計" });
  const yen = data.jp.items.reduce((sum, item) => sum + item.price, 0);
  const cents = data.us.items.reduce((sum, item) => sum + item.price, 0);
  const usd = (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const estimate = Math.round(cents * 1_451_234 / 1_000_000);
  await summary.locator("input").fill("１４５．１２３４");
  for (const region of ["us", "jp"] as const) {
    if (region === "jp") await settings(page, { region });
    assert.equal(await page.locator("article").count(), data[region].items.filter((p) => p.delivery === "account").length);
    await summary.getByText(`≈ ${estimate.toLocaleString("en-US")} JPY`, { exact: true }).waitFor();
    assert.deepEqual(await summary.locator("b").allTextContents(), [yen.toLocaleString("en-US"), usd]);
    assert.deepEqual(await summary.getByText(/件無報價/).allTextContents(), [data.jp, data.us].map(
      (catalog) => `有 ${wishlist.size - catalog.items.length} 件無報價，未計入`));
  }
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});

test("Global languages, search and comparison preserve the selected market and character", async (t) => {
  const { page, reads, writes, errors } = await openStore(t);
  const jp = data.jp.items.find((item) => item.price > 0 && data.us.items.some((us) => us.id === item.id && us.price > 0))!;
  const us = data.us.items.find((item) => item.id === jp.id)!;
  await page.addInitScript((id) => {
    localStorage.setItem("ffxiv-global-list-v1", JSON.stringify({ purchased: [], wishlist: [id] }));
  }, jp.id);
  await visitGlobal(page, "jp");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const card = page.locator("article");
  const search = page.getByLabel("搜尋商品名稱", { exact: true });
  const saved = await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles"));

  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await search.fill(us.name.toUpperCase());
  assert.equal(await card.count(), 1);
  assert.equal(await card.locator("h3").innerText(), jp.name);
  await settings(page, { ui: "en", product: "en" });
  assert.equal(await card.locator("h3").innerText(), us.name);
  assert.equal(await card.locator("a").getAttribute("href"), jp.detailUrl);
  assert.ok((await card.textContent())?.includes("JPY"));
  await page.getByLabel("Search items", { exact: true }).fill(jp.name);
  await page.getByRole("switch", { name: "Compare prices" }).click();
  assert.deepEqual(await card.locator("h3").allTextContents(), [jp.name, us.name]);
  assert.deepEqual(await card.locator("a").evaluateAll((links) => links.map((link) => link.getAttribute("href"))),
    [jp.detailUrl, us.detailUrl]);
  const summary = page.getByRole("region", { name: "Wishlist total" });
  const rate = summary.locator("input");
  assert.equal(await rate.inputValue(), "");
  assert.ok((await summary.innerText()).includes(jp.price.toLocaleString("en-US")));
  assert.ok((await summary.innerText()).includes((us.price / 100).toFixed(2)));
  await rate.fill("150");
  const yen = `≈ ${Math.round(us.price * 1.5).toLocaleString("en-US")} JPY`;
  await card.getByText(yen, { exact: true }).waitFor();
  await summary.getByText(yen, { exact: true }).waitFor();
  await rate.fill("-2");
  await summary.getByRole("alert").waitFor();
  assert.ok(!(await card.innerText()).includes("≈"));
  await settings(page, { region: "us" });
  await settings(page, { ui: "ja", product: "ja" });
  await page.getByRole("switch", { name: "価格を比較" }).click();
  assert.equal(await card.locator("h3").innerText(), jp.name);
  assert.equal(await card.locator("a").getAttribute("href"), us.detailUrl);
  assert.ok((await card.textContent())?.includes("USD"));
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  await page.reload();
  await page.getByRole("switch", { name: "価格を比較" }).waitFor();
  await page.locator("#profile-toggle").click();
  assert.equal(await page.getByRole("combobox", { name: "表示言語" }).inputValue(), "ja");
  assert.equal(await page.locator("#product-language").inputValue(), "ja");
  assert.equal(await page.locator("#store-region").inputValue(), "us");
  await page.locator("#profile-toggle").click();
  assert.equal(await page.getByRole("switch", { name: "価格を比較" }).getAttribute("aria-checked"), "false");
  await switchStore(page, "tc");
  await page.getByText("水晶商城", { exact: true }).waitFor();
  assert.equal(await page.locator("select").count(), 0);
  assert.equal(await page.title(), "FFXIV 水晶商城清單");
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});
