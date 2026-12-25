import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PALETTES, definedColors, findStockColors, scanDirectory } from "./stockColors";

// This file is in scripts/ and the scan covers src/, so the stock colours planted below never trip the scan.
const SRC = join(__dirname, "..", "src");

function found(source: string, defined?: ReadonlySet<string>): string[] {
  return findStockColors(source, defined).map((hit) => hit.text);
}

// Arbitrary values and properties are put together here, not written out: Tailwind scans this file too, and written out
// they are valid classes that it would add to the stylesheet.
const arbitrary = (utility: string, value: string) => `${utility}-[${value}]`;
const shorthand = (utility: string, variable: string) => `${utility}-(${variable})`;
const property = (name: string, value: string) => `[${name}:${value}]`;

test("findStockColors flags every shade of every stock palette", () => {
  for (const palette of PALETTES) {
    for (const shade of [50, 100, 500, 900, 950]) {
      const name = `text-${palette}-${shade}`;
      assert.deepEqual(found(name), [name]);
    }
  }
});

test("findStockColors flags side and variant forms, and reports the utility without them", () => {
  const samples: Array<[string, string[]]> = [
    ["border-t-red-500", ["border-t-red-500"]],
    ["hover:bg-blue-600/50", ["bg-blue-600"]],
    ["ring-offset-slate-900", ["ring-offset-slate-900"]],
    ["dark:md:hover:text-emerald-400", ["text-emerald-400"]],
    ["group-hover/card:bg-amber-100", ["bg-amber-100"]],
    ["[&>svg]:fill-yellow-300", ["fill-yellow-300"]],
    ["!bg-zinc-800", ["bg-zinc-800"]],
    ["bg-zinc-800!", ["bg-zinc-800"]],
    ["bg-lime-500/[0.4]", ["bg-lime-500"]],
    ["from-pink-400 via-fuchsia-500 to-rose-600", ["from-pink-400", "via-fuchsia-500", "to-rose-600"]],
    ["divide-neutral-700 decoration-stone-400", ["divide-neutral-700", "decoration-stone-400"]],
    ["accent-teal-500 caret-cyan-300", ["accent-teal-500", "caret-cyan-300"]],
    ['<p className="bg-night text-orange-500 shadow-panel">', ["text-orange-500"]],
    ["@apply bg-gray-900 text-sky-100;", ["bg-gray-900", "text-sky-100"]],
    ["`${open ? 'bg-indigo-500' : 'bg-violet-500'}`", ["bg-indigo-500", "bg-violet-500"]],
  ];
  for (const [sample, expected] of samples) assert.deepEqual(found(sample), expected, sample);
});

test("findStockColors flags black and white utilities, which no theme token defines", () => {
  const samples: Array<[string, string[]]> = [
    ["bg-white", ["bg-white"]],
    ["text-black", ["text-black"]],
    ["border-white/10", ["border-white"]],
    ["hover:bg-black/50", ["bg-black"]],
    ["ring-offset-white", ["ring-offset-white"]],
    ["border-t-black", ["border-t-black"]],
    ["shadow-black/40", ["shadow-black"]],
    ["from-black via-white to-black", ["from-black", "via-white", "to-black"]],
    ["text-shadow-white mask-linear-from-black", ["text-shadow-white", "mask-linear-from-black"]],
    ["outline-white fill-black", ["outline-white", "fill-black"]],
    ["stroke-white divide-black", ["stroke-white", "divide-black"]],
    ["@apply text-white;", ["text-white"]],
  ];
  for (const [sample, expected] of samples) assert.deepEqual(found(sample), expected, sample);
});

test("findStockColors flags arbitrary values, properties and styles that read a stock colour", () => {
  const samples: Array<[string, string[]]> = [
    [arbitrary("bg", "var(--color-red-500)"), ["--color-red-500"]],
    [arbitrary("ring", "color:var(--color-white)"), ["--color-white"]],
    [shorthand("text", "--color-sky-500"), ["--color-sky-500"]],
    [property("color", "var(--color-gray-500)"), ["--color-gray-500"]],
    [property("--tw-ring-color", "var(--color-black)"), ["--color-black"]],
    [arbitrary("bg", "theme(colors.red.500)"), ["colors.red.500"]],
    [arbitrary("bg", "theme(colors.red[500])"), ["colors.red[500]"]],
    [arbitrary("text", "theme(colors.white)"), ["colors.white"]],
    ["color: var(--color-blue-600);", ["--color-blue-600"]],
    ["background: color-mix(in oklab, var(--color-rose-500) 40%, transparent);", ["--color-rose-500"]],
    ["border-color: theme(--color-teal-400);", ["--color-teal-400"]],
    ['style={{ color: "var(--color-slate-300)" }}', ["--color-slate-300"]],
  ];
  for (const [sample, expected] of samples) assert.deepEqual(found(sample), expected, sample);
});

test("findStockColors leaves the project's colours and look-alikes alone", () => {
  const samples = [
    "bg-night text-gold-light border-gold/22 ring-aether/20 hover:bg-panel-hover",
    "fill-gold-ink text-aether-ink shadow-offset bg-transparent",
    "--color-night: #0b1121; --color-gold-light: #f3dfa8;",
    "--color-*: initial;",
    "font-black whitespace-nowrap",
    "an off-white page with near-black ink",
    "text-white-glow bg-black-ink --color-white-glow: #fff;",
    arbitrary("bg", "#0b1121"),
    arbitrary("text", "var(--color-gold)"),
    property("color", "red"),
  ];
  for (const sample of samples) assert.deepEqual(found(sample), [], sample);
});

test("findStockColors lets a colour through that the theme defines", () => {
  assert.deepEqual(found("text-mist text-mist-500", new Set(["mist"])), ["text-mist-500"]);
  const defined = new Set(["white", "red-500"]);
  assert.deepEqual(found("bg-white text-white/80 hover:ring-offset-white", defined), []);
  assert.deepEqual(found(property("color", "var(--color-white)"), defined), []);
  assert.deepEqual(found("bg-red-500 border-red-500/20", defined), []);
  assert.deepEqual(found("bg-black bg-red-400 bg-blue-500", defined), ["bg-black", "bg-red-400", "bg-blue-500"]);
});

test("definedColors lists the colours of the @theme blocks", () => {
  const css = `
    @import "tailwindcss";
    @theme {
      --color-*: initial; /* drops the stock palette */
      --spacing-gutter: 2rem;
      --color-night: #0b1121;
      --color-gold-light: #f3dfa8;
      --radius-card: 6px;
    }
    @theme inline {
      --color-white: #fff;
      --font-body: var(--font-noto);
    }
    :root { --color-outside: #000; }
  `;
  assert.deepEqual([...definedColors(css)], ["night", "gold-light", "white"]);
});

test("PALETTES names every palette of Tailwind's default theme", () => {
  const theme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf-8");
  const palettes = new Set(Array.from(theme.matchAll(/--color-([a-z]+)-\d+:/g), (match) => match[1]));
  assert.ok(palettes.size > 0, "found no palette in Tailwind's theme.css");
  assert.deepEqual([...palettes].filter((palette) => !PALETTES.includes(palette)), []);
});

test("scanDirectory looks through .ts, .tsx and .css files, and says where it found a colour", () => {
  const dir = mkdtempSync(join(tmpdir(), "stock-colors-"));
  try {
    mkdirSync(join(dir, "nested"));
    writeFileSync(join(dir, "a.tsx"), 'export const Note = () => (\n  <p className="bg-night text-gray-500">note</p>\n);\n');
    writeFileSync(join(dir, "nested", "b.ts"), 'export const tone = "bg-white";\n');
    writeFileSync(join(dir, "c.css"), ".a { @apply border-t-red-500; }\n.b { color: var(--color-blue-600); }\n");
    writeFileSync(join(dir, "d.md"), "text-gray-500 is not looked at: this is not code\n");
    writeFileSync(join(dir, "e.tsx"), 'export const Ok = () => <p className="bg-night text-gold">ok</p>;\n');

    const { files, hits } = scanDirectory(dir);
    assert.deepEqual(files, ["a.tsx", "c.css", "e.tsx", join("nested", "b.ts")]);
    assert.deepEqual(hits.map((hit) => `${hit.file}:${hit.line}:${hit.column} ${hit.text}`), [
      "a.tsx:2:26 text-gray-500",
      "c.css:1:13 border-t-red-500",
      "c.css:2:17 --color-blue-600",
      `${join("nested", "b.ts")}:1:22 bg-white`,
    ]);
    assert.equal(scanDirectory(dir, new Set(["white"])).hits.length, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("src names no Tailwind stock colour", () => {
  const defined = definedColors(readFileSync(join(SRC, "app", "globals.css"), "utf-8"));
  assert.ok(defined.size > 0, "found no colour tokens in src/app/globals.css");

  const { files, hits } = scanDirectory(SRC, defined);
  // An empty result only counts if the scan saw the stylesheet and the code.
  assert.ok(files.includes(join("app", "globals.css")), "the scan skipped globals.css");
  assert.ok(files.some((file) => file.endsWith(".tsx")), "the scan skipped the components");
  assert.ok(files.some((file) => file.endsWith(".ts")), "the scan skipped the code");

  const report = hits.map((hit) => `  src/${hit.file}:${hit.line}:${hit.column}  ${hit.text}`);
  assert.equal(
    hits.length,
    0,
    [
      "src/app/globals.css sets `--color-*: initial`, so Tailwind's stock colours don't exist and these generate no CSS.",
      `Use a token from its @theme block instead: ${[...defined].join(", ")}.`,
      ...report,
    ].join("\n"),
  );
});
