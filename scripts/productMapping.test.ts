import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import global from "../data/global.json";
import tc from "../data/items.json";
import mapping from "../data/product-mapping.json";
import review from "../data/product-mapping-review.json";
import { indexQuotes, type GlobalCatalogs } from "../src/lib/regionalPrices";
import { productReport, savedReport } from "./productMapping";

const quotes = indexQuotes(global as GlobalCatalogs);
const products = new Map(tc.items.map((item) => [item.id, item]));

test("the saved report agrees with both catalogs and the reviewed IDs", () => {
  for (const [file, data] of [["product-mapping", mapping], ["product-mapping-review", review]] as const) {
    // JSON.parse silently keeps only the last occurrence of a repeated key.
    const raw = readFileSync(join(__dirname, "../data", file + ".json"), "utf8");
    const keys = [...raw.matchAll(/^  "([^"]+)":/gm)].map((match) => match[1]);
    assert.deepEqual(keys, Object.keys(data).sort());
  }
  assert.equal(savedReport(), readFileSync(join(__dirname, "../docs/product-mapping.csv"), "utf8"),
    "Regenerate the trilingual report with npm run mapping:report");
});

test("full IDs distinguish shared codes, sale relistings and different editions", () => {
  assert.equal(mapping.P0003_250604184132, "global:26"); // Yda
  assert.equal(mapping.P0003_250605102518, "global:27"); // Papalymo
  assert.equal(mapping.M0011_250611000121, "global:643"); // Rubellite Carbuncle
  assert.equal(mapping.M0011_250611000124, "global:662"); // Chocobo Carriage
  assert.equal(mapping.F0058_260112172739, "global:952"); // Iceheart's original ID
  assert.equal(mapping.O0010_260113145527, "global:768"); // Piano
  assert.equal(mapping.O0014_260113093342, "global:923"); // Orchestral
  const original = products.get("F0058_260112172739")!;
  const sale = { ...original, price: 1, detailUrl: "sale" };
  const other = { ...original, id: "F0058_2611091450545235c34" };
  const links = { [original.id]: "global:952" };
  assert.equal(productReport([other, sale], quotes, links, {}), productReport([original], quotes, links, {}));
});

test("linked products stay in compatible categories and preserve pack sizes", () => {
  const categories: Record<string, string[]> = {
    幻想藥水: ["Fantasia"], 時尚美學: ["Costume Set", "Armor", "Modern Aesthetics"],
    臉部彩繪: ["Face Paint"], 時尚飾品: ["Accessories"],
    主線進度: ["Tales of Adventure"], 光之戰士的旅程: ["Tales of Adventure"],
    坐騎: ["Mounts"], 迷你寵物: ["Minions"], 陸行鳥裝備: ["Chocobo Barding"],
    武器: ["Weapons"], 防具: ["Armor"], 工具: ["Tools"], 情感動作: ["Emotes"],
    永結同心: ["Eternal Bond"], 房屋裝潢: ["Housing"], 管弦樂譜: ["Orchestrion Rolls"],
    染劑: ["Dyes"], 限時組合包: ["Value Bundles"],
  };
  for (const [id, target] of Object.entries(mapping)) {
    const item = products.get(id)!;
    const { jp, us } = quotes.get(target)!;
    if (us) assert.ok(categories[item.subCategoryName]?.includes(us.mainCategoryName), id + " " + us.name);
    if (jp) {
      const count = item.name.match(/(\d+)入組/)?.[1] ?? "1";
      // The Carbuncle Lamp Set lists its three colors only in the Taiwan title.
      const jpCount = target === "global:320" ? "3" : jp.name.match(/(\d+)個/)?.[1] ?? "1";
      assert.equal(count, jpCount, item.name + " / " + jp.name);
    }
  }
});

test("review candidates and missing singles never fill the match columns", () => {
  const dyes = { candidates: ["global:58", "global:59"], reason: "核對色樣" };
  const pending = {
    D0018_250611000018: dyes,
    D0019_250611000019: dyes,
    H0071_260113143310: { candidates: [], reason: "缺少單張海報" },
  };
  const csv = productReport(tc.items, quotes, {}, pending);
  assert.match(csv, /"待確認","染劑","特製金屬藍染劑","","","D0018_250611000018","","","global:58 .*global:59 /);
  assert.match(csv, /"未找到單品",.*"H0071_260113143310","","","","/);
  assert.doesNotMatch(csv, /"已配對"/);
});

test("rejects orphan IDs, ambiguous matches and inconsistent review entries", () => {
  const items = [{ id: "a", name: "A", subCategoryName: "test" }, { id: "b", name: "B", subCategoryName: "test" }];
  const candidate = { candidates: ["global:1"], reason: "check" };
  const links = { a: "global:1" };
  assert.throws(() => productReport([...items, items[0]], quotes, {}, {}), /Duplicate Taiwan/);
  assert.throws(() => productReport(items, quotes, { c: "global:1" }, {}), /Unknown Taiwan/);
  assert.throws(() => productReport(items, quotes, { a: "global:missing" }, {}), /Unknown Global/);
  assert.throws(() => productReport(items, quotes, { ...links, b: "global:1" }, {}), /Duplicate Global/);
  assert.throws(() => productReport(items, quotes, links, { a: candidate }), /Already linked: a/);
  assert.throws(() => productReport(items, quotes, links, { b: candidate }), /Already linked: global:1/);
  assert.throws(() => productReport(items, quotes, {}, { b: { ...candidate, reason: "" } }), /Invalid review/);
  assert.throws(() => productReport(items, quotes, {}, { b: { ...candidate, candidates: ["missing"] } }), /Unknown Global/);
});

test("CSV escapes names and leaves an absent regional label blank", () => {
  const items = [{ id: "a", name: '=1,"test"', subCategoryName: "test" }];
  const us = quotes.get("global:1")!.us!;
  const csv = productReport(items, new Map([[us.id, { us }]]), { a: us.id }, {});
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("\"'=1,\"\"test\"\"\",\"\",\"Phial of Fantasia\""));
});
