import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFontText } from "./fontText";

test("collectFontText covers ASCII, catalogue names and non-ASCII source text", () => {
  const text = collectFontText({
    items: [{ name: "伊塞勒套裝 Ver.2", mainCategoryName: "外觀與造型", subCategoryName: "時尚美學" }],
    sources: ['const a = "搜尋商品名稱…";\n', "−30% 𠀋"],
  });
  const chars = Array.from(text);
  for (const ch of [" ", "A", "~", "伊", "外", "時", "搜", "…", "−", "𠀋"]) assert.ok(chars.includes(ch), ch);
  assert.ok(!chars.includes("\n"));
  assert.equal(new Set(chars).size, chars.length);
  assert.deepEqual(chars, [...chars].sort((a, b) => a.codePointAt(0)! - b.codePointAt(0)!));
});

test("collectFontText without input is exactly the printable ASCII range", () => {
  const printableAscii = Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) => String.fromCharCode(0x20 + i)).join("");
  assert.equal(collectFontText({ items: [], sources: ["\t\n\r"] }), printableAscii);
});
