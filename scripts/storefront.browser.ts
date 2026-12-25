import assert from "node:assert/strict";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { chromium } from "playwright";
import data from "../data/global.json";
import tc from "../data/items.json";
import type { Profile } from "../src/types";

const base = "https://shop.test";

// Exercise the actual static export without a web server or external requests.
async function openStore(t: TestContext, width = 390) {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: "block" });
  page.setDefaultTimeout(8000);
  const remote = new Map<string, Profile>();
  const errors: string[] = [];
  const writes: Profile[] = [];
  const reads: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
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
  return { page, remote, writes, reads, errors };
}

test("switching stores flushes pending edits to separate APIs and retains Global region filters", async (t) => {
  const { page, remote, writes, errors } = await openStore(t);
  const jp = data.jp.items.find((j) => data.us.items.some((u) => u.id === j.id))!;
  const us = data.us.items.find((u) => u.id === jp.id)!;
  const cards = page.locator("article");
  const readTc = () => page.evaluate(() => localStorage.getItem("ffxiv-tc-profiles"));
  await page.goto(base);
  await page.waitForFunction(() => localStorage.getItem("ffxiv-tc-profiles") !== null);
  await cards.first().getByLabel(/^標記已購買/).click();
  const tcSave = await readTc();
  assert.ok(tcSave);
  const profile = JSON.parse(tcSave).profiles[0];
  assert.deepEqual(profile.purchased, [tc.items[0].id]);
  // Leave before the two-second debounce expires.
  await page.locator('a[href="/global/#jp"]').click();
  const jpCard = cards.filter({ has: page.locator(`a[href="${jp.detailUrl}"]`) });
  await jpCard.getByLabel(/^加入願望清單/).click();
  await jpCard.getByLabel(/^標記已購買/).click();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  assert.equal(await cards.count(), 1);
  assert.ok((await page.locator("header").textContent())?.includes(jp.price.toLocaleString("en-US") + "JPY"));
  await page.locator('a[href="#us"]').click();
  await page.locator('article h3[lang="en-us"]').first().waitFor();
  const nav = page.getByRole("navigation", { name: "商城版本" });
  assert.equal(await nav.locator('[aria-current="page"]').getAttribute("href"), "#us");
  assert.ok(await nav.evaluate((node) => node.scrollWidth <= node.clientWidth));
  const backgrounds = await nav.getByRole("link").evaluateAll((links) =>
    links.map((link) => getComputedStyle(link).backgroundColor));
  assert.notEqual(backgrounds[1], backgrounds[2]);
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator("a").getAttribute("href"), us.detailUrl);
  assert.equal(await cards.locator("img").getAttribute("src"), us.imageUrl);
  assert.equal(await cards.locator("h3").textContent(), us.name);
  assert.ok((await page.locator("header").textContent())?.includes((us.price / 100).toFixed(2) + "USD"));
  await page.locator('nav[aria-label="商城版本"] a[href="/"]').click();
  await page.locator('article h3:not([lang])').first().waitFor();
  await page.locator('a[href="/global/#us"]').click();
  await page.locator('article h3[lang="en-us"]').first().waitFor();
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
  await page.goto(base + "/global/#us");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const panel = page.locator("#profile-panel");
  const menu = page.locator('[aria-controls="profile-panel"]');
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

test("Global languages, search and comparison preserve the selected market and character", async (t) => {
  const { page, reads, writes, errors } = await openStore(t);
  const jp = data.jp.items.find((item) => item.price > 0 && data.us.items.some((us) => us.id === item.id && us.price > 0))!;
  const us = data.us.items.find((item) => item.id === jp.id)!;
  await page.addInitScript((id) => {
    localStorage.setItem("ffxiv-global-list-v1", JSON.stringify({ purchased: [], wishlist: [id] }));
  }, jp.id);
  await page.goto(base + "/global/#jp");
  await page.getByText("僅存本機", { exact: true }).waitFor();
  const select = page.getByRole("combobox");
  const card = page.locator("article");
  const search = page.getByLabel("搜尋商品名稱", { exact: true });
  const saved = await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles"));

  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await search.fill(us.name.toUpperCase());
  assert.equal(await card.count(), 1);
  assert.equal(await card.locator("h3").innerText(), jp.name);
  await select.selectOption("en");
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
  await page.locator('a[href="#us"]').click();
  await page.locator('a[href="#us"][aria-current="page"]').waitFor();
  await select.selectOption("ja");
  await page.getByRole("switch", { name: "価格を比較" }).click();
  assert.equal(await card.locator("h3").innerText(), jp.name);
  assert.equal(await card.locator("a").getAttribute("href"), us.detailUrl);
  assert.ok((await card.textContent())?.includes("USD"));
  assert.equal(await page.evaluate(() => localStorage.getItem("ffxiv-global-profiles")), saved);
  await page.reload();
  await page.getByRole("combobox", { name: "表示言語" }).waitFor();
  assert.equal(await select.inputValue(), "ja");
  assert.equal(await page.getByRole("switch", { name: "価格を比較" }).getAttribute("aria-checked"), "false");
  await page.locator('a[href="/"]').first().click();
  await page.getByText("水晶商城", { exact: true }).waitFor();
  assert.equal(await select.count(), 0);
  assert.equal(await page.title(), "FFXIV 水晶商城清單");
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
});
