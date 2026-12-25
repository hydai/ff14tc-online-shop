import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { chromium } from "playwright";
import data from "../data/global.json";
import tc from "../data/items.json";
import type { Profile } from "../src/types";

// Exercise the actual static export without a web server or external requests.
test("switching stores preserves pending TC edits and keeps Global tracking local", async (t) => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const base = "https://shop.test";
  const errors: string[] = [];
  const writes: Profile[] = [];
  const reads: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/profiles/")) {
      const headers = {
        "access-control-allow-origin": base,
        "access-control-allow-methods": "GET, PUT, OPTIONS",
        "access-control-allow-headers": "Content-Type",
      };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      if (request.method() === "PUT") {
        writes.push(request.postDataJSON());
        return route.fulfill({ json: {}, headers });
      }
      reads.push(url.pathname);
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
  await page.getByText("前往國際服", { exact: true }).click();
  const jpCard = cards.filter({ has: page.locator(`a[href="${jp.detailUrl}"]`) });
  await jpCard.getByLabel(/^加入願望清單/).click();
  await jpCard.getByLabel(/^標記已購買/).click();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  assert.equal(await cards.count(), 1);
  assert.ok((await page.locator("header").textContent())?.includes(jp.price.toLocaleString("en-US") + "JPY"));
  await page.locator('a[href="#us"]').click();
  await page.locator('article h3[lang="en-us"]').first().waitFor();
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator("a").getAttribute("href"), us.detailUrl);
  assert.equal(await cards.locator("img").getAttribute("src"), us.imageUrl);
  assert.equal(await cards.locator("h3").textContent(), us.name);
  assert.ok((await page.locator("header").textContent())?.includes((us.price / 100).toFixed(2) + "USD"));
  await page.reload();
  await page.locator('article h3[lang="en-us"]').first().waitFor();
  await page.getByRole("switch", { name: "只看願望清單" }).click();
  await cards.getByLabel(/^取消已購買/).waitFor();
  assert.equal(await cards.count(), 1);
  assert.equal(await readTc(), tcSave);
  assert.deepEqual(reads, []);
  assert.deepEqual(writes, [profile]);
  assert.deepEqual(errors, []);
});
