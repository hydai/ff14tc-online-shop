import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import subsetFont from "subset-font";
import type { CrawlResult } from "../src/types";
import { collectFontText } from "./fontText";

// Noto Sans TC (variable weight), pinned to a google/fonts commit. Cut down to the characters the site uses.
const SOURCE_URL = "https://raw.githubusercontent.com/google/fonts/3be1884c48c3e45b52ecc725676a08f87776373e/ofl/notosanstc/NotoSansTC%5Bwght%5D.ttf";
const SOURCE_SHA256 = "864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f";
const CACHE_FILE = "node_modules/.cache/noto-sans-tc/NotoSansTC-wght-3be1884.ttf";
const OUTPUT_FILE = "src/app/fonts/noto-sans-tc.woff2";

const ROOT = join(__dirname, "..");

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

// fetch reports every network failure as "fetch failed"; the reason is in the cause.
function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = err.cause;
  if (!(cause instanceof Error)) return err.message;
  // A refused or timed-out connection to a host with several addresses is an AggregateError with an empty message.
  return cause.message || (cause as NodeJS.ErrnoException).code || err.message;
}

async function download(url: string): Promise<Buffer> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
    return Buffer.from(await response.arrayBuffer());
  } catch (err) {
    throw new Error(`Could not download ${url}: ${describeError(err)}`);
  }
}

// What the loader reaches for. Every option has the real value as its default; a test passes its own, so that it needs
// neither the network nor the real font, whose checksum no test data can have.
export interface SourceFontOptions {
  cachePath?: string;
  download?: (url: string) => Promise<Buffer>;
  expectedSha256?: string;
}

// The pinned source font: from the cache when its checksum matches, otherwise downloaded and checked.
export async function loadSourceFont({
  cachePath = join(ROOT, CACHE_FILE),
  download: fetchFont = download,
  expectedSha256 = SOURCE_SHA256,
}: SourceFontOptions = {}): Promise<Buffer> {
  if (existsSync(cachePath)) {
    const cached = readFileSync(cachePath);
    if (sha256(cached) === expectedSha256) return cached;
  }

  const downloaded = await fetchFont(SOURCE_URL);
  const actual = sha256(downloaded);
  if (actual !== expectedSha256) {
    throw new Error(`Noto Sans TC from ${SOURCE_URL} has SHA-256 ${actual}, expected ${expectedSha256}`);
  }
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(cachePath, downloaded);
  return downloaded;
}

// The page's source files. Tests are skipped: they never render, and their fixtures may use characters the font lacks.
function readSourceFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf-8" })
    // Japanese interface text uses the system Japanese font, like product names.
    .filter((file) => file !== join("app", "global", "ja.ts") && !file.endsWith(".ja.tsx"))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => readFileSync(join(dir, file), "utf-8"));
}

// harfbuzzjs is ESM-only and this script runs as CommonJS under tsx, hence the dynamic import.
async function findMissingChars(font: Buffer, chars: string[]): Promise<string[]> {
  const { Blob: FontBlob, Face } = await import("harfbuzzjs");
  const supported = new Set(new Face(new FontBlob(font)).collectUnicodes());
  return chars.filter((ch) => !supported.has(ch.codePointAt(0)!));
}

async function main() {
  const source = await loadSourceFont();

  const { items } = JSON.parse(readFileSync(join(ROOT, "data/items.json"), "utf-8")) as CrawlResult;
  const text = collectFontText({ items, sources: readSourceFiles(join(ROOT, "src")) });
  const chars = Array.from(text);

  const missing = await findMissingChars(source, chars);
  if (missing.length > 0) {
    const list = missing.map((ch) => `${ch} (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")})`);
    console.warn(`Characters the site uses that Noto Sans TC lacks (${missing.length}): ${list.join(", ")}`);
  }

  const subset = await subsetFont(source, text, {
    targetFormat: "woff2",
    variationAxes: { wght: { min: 500, max: 900 } },
    // Keep the licence description and URL in the font's name table (name IDs 13 and 14).
    preserveNameIds: [13, 14],
  });
  const outputPath = join(ROOT, OUTPUT_FILE);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, subset);

  console.log(`noto-sans-tc.woff2: ${chars.length} characters, ${missing.length} missing, ${Math.round(subset.length / 1024)} KB`);
}

// Only when run as a script: a test imports loadSourceFont and must not start a build.
if (require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
