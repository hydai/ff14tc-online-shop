import { test } from "node:test";
import assert from "node:assert/strict";
import { getAvatarLetter, getDisplayName, getHudProgress } from "./headerDisplay";

test("getHudProgress rounds to one decimal and 24 segments", () => {
  assert.deepEqual(getHudProgress(171, 732), { percentText: "23.4", filledSegments: 6 });
  assert.deepEqual(getHudProgress(1, 732), { percentText: "0.1", filledSegments: 0 });
  assert.deepEqual(getHudProgress(0, 732), { percentText: "0.0", filledSegments: 0 });
  assert.deepEqual(getHudProgress(0, 0), { percentText: "0.0", filledSegments: 0 });
});

test("getHudProgress caps at 100% when purchases include delisted items", () => {
  assert.deepEqual(getHudProgress(732, 732), { percentText: "100.0", filledSegments: 24 });
  assert.deepEqual(getHudProgress(800, 732), { percentText: "100.0", filledSegments: 24 });
});

test("getAvatarLetter takes the first character of the trimmed name", () => {
  assert.equal(getAvatarLetter("米娜・星語"), "米");
  assert.equal(getAvatarLetter("  光之戰士"), "光");
  assert.equal(getAvatarLetter("𠀋角色"), "𠀋");
  assert.equal(getAvatarLetter(""), "");
});

test("getAvatarLetter is empty for a name of only whitespace, so the avatar keeps its person icon", () => {
  assert.equal(getAvatarLetter("   "), "");
  assert.equal(getAvatarLetter("\u3000"), "");
  assert.equal(getAvatarLetter("\t\n"), "");
});

test("getDisplayName falls back to 未命名角色 for a blank name", () => {
  assert.equal(getDisplayName("米娜・星語"), "米娜・星語");
  assert.equal(getDisplayName(""), "未命名角色");
  assert.equal(getDisplayName("   "), "未命名角色");
  assert.equal(getDisplayName("\u3000"), "未命名角色");
});
