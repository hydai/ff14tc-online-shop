import type { StoreItem } from "../src/types";

const ASCII_FIRST = 0x20;
const ASCII_LAST = 0x7e;

function codePointOf(ch: string): number {
  return ch.codePointAt(0)!;
}

// The characters the site's font has to cover, once each and sorted by code point:
// - printable ASCII, for search input, prices and Latin text;
// - every character of the catalogue's names, which live in data/items.json, not in the code;
// - every character above U+007E in the source files, which is the interface text.
// In the sources, only characters up to U+007E are left out: printable ASCII is already in,
// and ASCII whitespace and control characters need no glyph.
// A character written as an HTML entity or an escape (`&copy;`, `\u00a9`) is not seen, so write such characters literally.
export function collectFontText(input: {
  items: Array<Pick<StoreItem, "name" | "mainCategoryName" | "subCategoryName">>;
  sources: string[];
}): string {
  const chars = new Set<string>();

  for (let code = ASCII_FIRST; code <= ASCII_LAST; code++) chars.add(String.fromCharCode(code));

  for (const item of input.items) {
    for (const name of [item.name, item.mainCategoryName, item.subCategoryName]) {
      for (const ch of name) chars.add(ch);
    }
  }

  for (const source of input.sources) {
    for (const ch of source) {
      if (codePointOf(ch) > ASCII_LAST) chars.add(ch);
    }
  }

  return [...chars].sort((a, b) => codePointOf(a) - codePointOf(b)).join("");
}
