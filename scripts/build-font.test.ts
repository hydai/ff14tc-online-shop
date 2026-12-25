import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadSourceFont } from "./build-font";

// Stand-ins for the pinned font: the real one is 11.9 MB, and no test data can have its checksum.
const FONT = Buffer.from("the pinned font");
const FONT_SHA256 = createHash("sha256").update(FONT).digest("hex");
const OTHER_FONT = Buffer.from("not the pinned font");
const OTHER_SHA256 = createHash("sha256").update(OTHER_FONT).digest("hex");

// A temp directory that goes with the test. The cache file sits one level down, as under node_modules/.cache, and is
// only there when the test gives it content.
function tempCache(t: TestContext, cached?: Buffer): { cacheDir: string; cachePath: string } {
  const dir = mkdtempSync(join(tmpdir(), "build-font-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cacheDir = join(dir, "cache");
  const cachePath = join(cacheDir, "font.ttf");
  if (cached) {
    mkdirSync(cacheDir);
    writeFileSync(cachePath, cached);
  }
  return { cacheDir, cachePath };
}

// A download that answers with `font`, counts its calls and never touches the network.
function fakeDownload(font: Buffer): { urls: string[]; download: (url: string) => Promise<Buffer> } {
  const urls: string[] = [];
  return {
    urls,
    download: async (url) => {
      urls.push(url);
      return font;
    },
  };
}

test("loadSourceFont uses a cached font with the right SHA-256 and downloads nothing", async (t) => {
  const { cachePath } = tempCache(t, FONT);
  const { urls, download } = fakeDownload(OTHER_FONT);

  const font = await loadSourceFont({ cachePath, download, expectedSha256: FONT_SHA256 });

  assert.deepEqual(font, FONT);
  assert.deepEqual(urls, []);
});

test("loadSourceFont replaces a cached font with the wrong SHA-256 by a download that matches", async (t) => {
  const { cachePath } = tempCache(t, OTHER_FONT);
  const { urls, download } = fakeDownload(FONT);

  const font = await loadSourceFont({ cachePath, download, expectedSha256: FONT_SHA256 });

  assert.deepEqual(font, FONT);
  assert.equal(urls.length, 1);
  assert.deepEqual(readFileSync(cachePath), FONT);
});

test("loadSourceFont throws on a download with the wrong SHA-256 and writes no cache", async (t) => {
  const { cacheDir, cachePath } = tempCache(t);
  const { urls, download } = fakeDownload(OTHER_FONT);

  await assert.rejects(
    loadSourceFont({ cachePath, download, expectedSha256: FONT_SHA256 }),
    new RegExp(`has SHA-256 ${OTHER_SHA256}, expected ${FONT_SHA256}`),
  );

  assert.equal(urls.length, 1);
  assert.equal(existsSync(cachePath), false);
  assert.equal(existsSync(cacheDir), false);
});
