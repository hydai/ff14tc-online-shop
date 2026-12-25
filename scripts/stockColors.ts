import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// src/app/globals.css clears Tailwind's `--color-*` namespace, so the stock colours do not exist in this project. A
// class that names one is no error: it generates no CSS, and the element silently goes without the colour. This finds
// those classes, and the theme variables behind them, so that a test can fail on them. It reads plain text, as Tailwind
// does, so a colour named in a comment counts too.

// Every palette of Tailwind's default theme. Each comes in the shades 50 to 950: `red-500`.
export const PALETTES = [
  "slate", "gray", "zinc", "neutral", "stone", "red", "orange", "amber", "yellow", "lime", "green",
  "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose",
  "mauve", "olive", "mist", "taupe",
];

// The first word of each utility that takes a colour: `bg-`, `ring-offset-`, `mask-linear-from-` and so on. Only black
// and white need it, as `font-black` is a weight and "off-white" is prose. Each keeps its hyphen: Tailwind scans this
// file too, and would add a bare word that is a utility to the stylesheet.
const COLOR_UTILITIES = [
  "accent-", "bg-", "border-", "caret-", "decoration-", "divide-", "drop-", "fill-", "from-", "inset-", "mask-",
  "outline-", "placeholder-", "ring-", "shadow-", "stroke-", "text-", "to-", "via-",
];

const ANY_PALETTE = PALETTES.join("|");

// Each pattern captures the colour's name in the theme, which is what a theme token can define.
const PATTERNS = [
  // A utility with a shade: `bg-red-500`, `border-t-slate-700/50`, `ring-offset-slate-900`. Any prefix will do, as with
  // a shade the name is unmistakable.
  new RegExp(`(?<![\\w-])(?:[a-z]+-)+((?:${ANY_PALETTE})-\\d+)(?![\\w-])`, "g"),
  // A black or white utility: `bg-white`, `ring-offset-black`, `from-white`.
  new RegExp(`(?<![\\w-])(?:${COLOR_UTILITIES.join("|")})(?:[a-z]+-)*(black|white)(?![\\w-])`, "g"),
  // The theme variable, wherever it is read: in `var()`, an arbitrary value or property, or a stylesheet.
  new RegExp(`--color-((?:${ANY_PALETTE})-\\d+|black|white)(?![\\w-])`, "g"),
  // The same through theme() and its old key path: `theme(colors.red.500)`, `theme(colors.red[500])`.
  new RegExp(`\\bcolors\\.((?:${ANY_PALETTE})[.\\[]\\d+\\]?|black|white)(?![\\w-])`, "g"),
];

export interface StockColorHit {
  /** What was found, without variants and opacity: `bg-red-500`, `--color-white`, `colors.red.500`. */
  text: string;
  /** The colour's name in the theme: `red-500`, `white`. */
  color: string;
  /** Where `text` starts in the source. */
  index: number;
}

// The stock colours that `source` names. `defined` holds the colours the theme does define, such as `white` once
// globals.css has a `--color-white`: naming those is fine.
export function findStockColors(source: string, defined: ReadonlySet<string> = new Set()): StockColorHit[] {
  const hits: StockColorHit[] = [];
  for (const pattern of PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      // `theme(colors.red[500])` names the same colour as `red-500`.
      const color = match[1].replace(/[.[]/g, "-").replace("]", "");
      if (!defined.has(color)) hits.push({ text: match[0], color, index: match.index });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

// The colours the stylesheet's @theme blocks define: `night` for `--color-night`. The `--color-*: initial` reset is not
// one of them.
export function definedColors(css: string): Set<string> {
  const colors = new Set<string>();
  for (const block of css.matchAll(/@theme\b[^{]*\{([^}]*)\}/g)) {
    for (const declaration of block[1].matchAll(/--color-([a-z0-9-]+)\s*:/g)) colors.add(declaration[1]);
  }
  return colors;
}

export interface LocatedHit extends StockColorHit {
  file: string;
  line: number;
  column: number;
}

// Looks for stock colours in every .ts, .tsx and .css file under `dir`. `files` lists them, relative to `dir`.
export function scanDirectory(dir: string, defined?: ReadonlySet<string>): { files: string[]; hits: LocatedHit[] } {
  const files = readdirSync(dir, { recursive: true, encoding: "utf-8" })
    .filter((file) => /\.(?:tsx?|css)$/.test(file))
    .sort();
  const hits = files.flatMap((file) => {
    const source = readFileSync(join(dir, file), "utf-8");
    return findStockColors(source, defined).map((hit) => {
      const before = source.slice(0, hit.index);
      return { ...hit, file, line: before.split("\n").length, column: hit.index - before.lastIndexOf("\n") };
    });
  });
  return { files, hits };
}
