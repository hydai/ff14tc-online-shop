import assert from "node:assert/strict";
import { test } from "node:test";
import { globalFixture } from "../../scripts/fixtures/globalCatalog";
import type { Profile } from "../types";
import { addMember, groupOf, parseGroups, removeMember, sharedPurchases } from "./accountGroups";
import { createGlobalCatalog } from "./globalCatalog";

const { items } = createGlobalCatalog(globalFixture());
const [coat, ride, boots] = items;
const a: Profile = { store: "global", id: "Player01", name: "A", purchased: [ride.id, coat.id], wishlist: [], updatedAt: 1 };
const b: Profile = { ...a, id: "Player02", name: "B", purchased: [], wishlist: [ride.id] };
const c: Profile = { ...a, id: "Player03", name: "C", purchased: [ride.id] };
const d: Profile = { ...a, id: "Player04", name: "D" };

test("local account groups are disjoint, with no automatic membership or remaining singletons", () => {
  assert.deepEqual(parseGroups(null), []);
  const groups = addMember(addMember([], a.id, b.id), c.id, d.id);
  assert.deepEqual(groups, [[a.id, b.id], [c.id, d.id]]);
  assert.deepEqual(parseGroups(JSON.stringify({ version: 1, groups })), groups);
  assert.equal(addMember(groups, a.id, c.id), groups);
  assert.equal(addMember(groups, b.id, b.id), groups);
  assert.deepEqual(removeMember(groups, a.id), [[c.id, d.id]]);
  const trio = addMember(removeMember(groups, d.id), b.id, c.id);
  assert.deepEqual(groupOf(trio, c.id), [a.id, b.id, c.id]);
  assert.deepEqual(removeMember(trio, b.id), [[a.id, c.id]]);
  assert.equal(groupOf(trio, d.id), undefined);
  assert.deepEqual(groups, [[a.id, b.id], [c.id, d.id]]);
});

test("reject malformed, overlapping or unsupported group data", () => {
  for (const groups of [null, {}, [null], [[a.id]], [[a.id, 13]], [[a.id, "invalid"]],
    [[a.id, a.id]], [[a.id, b.id], [c.id, b.id]]]) {
    assert.throws(() => parseGroups(JSON.stringify({ version: 1, groups })));
  }
  assert.throws(() => parseGroups('{"version":2,"groups":[]}'));
  assert.throws(() => parseGroups("corrupt"));
});

test("only account-wide purchases from current Global group members are inherited", () => {
  const profiles = [{ ...a, purchased: [...a.purchased, "global:900"], wishlist: [boots.id] }, b, c];
  const original = structuredClone(profiles);
  const groups = [[a.id, b.id]];
  const shared = sharedPurchases(items, profiles, groups, b);
  assert.deepEqual([...shared], [[ride.id, a.name]]);
  assert.equal(sharedPurchases(items, profiles, groups, undefined).size, 0);
  assert.equal(sharedPurchases(items, profiles, [], b).size, 0);
  assert.equal(sharedPurchases(items, profiles, groups, a).size, 0);
  assert.equal(sharedPurchases(items, [b, c], groups, b).size, 0);
  assert.equal(sharedPurchases(items, [{ ...a, store: "tc" }, b], groups, b).size, 0);
  assert.equal(sharedPurchases(items, profiles, groups, { ...b, store: "tc" }).size, 0);
  assert.equal(sharedPurchases([coat], profiles, groups, b).size, 0);
  assert.equal(sharedPurchases([{ ...ride, delivery: "character" }], profiles, groups, b).size, 0);
  assert.deepEqual(profiles, original);
});

test("explicit purchases stay editable and removing the last source clears shared ownership", () => {
  const groups = [[a.id, b.id, c.id]];
  const own = { ...b, purchased: [ride.id] };
  assert.equal(sharedPurchases(items, [a, own, c], groups, own).size, 0);
  assert.deepEqual([...sharedPurchases(items, [a, b, c], groups, b)], [[ride.id, a.name]]);
  const unmarked = { ...a, purchased: [] };
  assert.deepEqual([...sharedPurchases(items, [unmarked, b, c], groups, b)], [[ride.id, c.name]]);
  assert.equal(sharedPurchases(items, [unmarked, b, c], removeMember(groups, c.id), b).size, 0);
  assert.equal(sharedPurchases(items, [unmarked, b, { ...c, purchased: [] }], groups, b).size, 0);
  assert.deepEqual(b.wishlist, [ride.id]);
});
