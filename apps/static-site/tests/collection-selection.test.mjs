import assert from "node:assert/strict";
import { test } from "node:test";
import {
  collectionGraph,
  deselectCollection,
  normalizeSelection,
  selectCollection,
  selectionChips,
  selectionState,
  toggleCollection,
} from "../src/components/search/collectionSelection.ts";

const node = (slug, ...children) => ({ slug, children });
// museum
// ├─ geodesie (also part of central)
// │  ├─ instruments
// │  │  ├─ theodolites
// │  │  └─ levels
// │  └─ maps
// └─ minerals
// central
// ├─ geodesie (same subtree as above)
// └─ archive
const geodesie = node(
  "collections/geodesie",
  node("collections/instruments", node("collections/theodolites"), node("collections/levels")),
  node("collections/maps"),
);
const graph = collectionGraph([
  node("collections/museum", geodesie, node("collections/minerals")),
  node("collections/central", geodesie, node("collections/archive")),
]);
const all = (slug) => [
  slug,
  ...{
    "collections/museum": [
      "collections/geodesie",
      "collections/instruments",
      "collections/theodolites",
      "collections/levels",
      "collections/maps",
      "collections/minerals",
    ],
  }[slug],
];

test("selecting a parent selects every descendant at any depth", () => {
  const selected = selectCollection(graph, [], "collections/museum");
  assert.deepEqual(new Set(selected), new Set(all("collections/museum")));
  assert.deepEqual(selectionChips(graph, selected), ["collections/museum"]);
  assert.equal(selectionState(graph, new Set(selected), "collections/theodolites"), "all");
  // Geodesie is shared, so Central is only partly selected.
  assert.equal(selectionState(graph, new Set(selected), "collections/central"), "some");
});

test("deselecting a deep child makes every ancestor partial and keeps adjacent selections as chips", () => {
  const selected = deselectCollection(graph, selectCollection(graph, [], "collections/museum"), "collections/levels");
  const set = new Set(selected);
  assert.equal(set.has("collections/levels"), false);
  for (const slug of ["collections/museum", "collections/geodesie", "collections/instruments"]) {
    assert.equal(set.has(slug), false, slug);
    assert.equal(selectionState(graph, set, slug), "some", slug);
  }
  assert.deepEqual(selectionChips(graph, selected), [
    "collections/theodolites",
    "collections/maps",
    "collections/minerals",
  ]);
});

test("deselecting a branch removes its descendants and keeps siblings", () => {
  const selected = toggleCollection(graph, selectCollection(graph, [], "collections/museum"), "collections/geodesie");
  assert.deepEqual(selected, ["collections/minerals"]);
});

test("reselecting the last missing child selects the parents again and collapses chips", () => {
  const partial = deselectCollection(graph, selectCollection(graph, [], "collections/museum"), "collections/levels");
  const selected = toggleCollection(graph, partial, "collections/levels");
  assert.deepEqual(new Set(selected), new Set(all("collections/museum")));
  assert.deepEqual(selectionChips(graph, selected), ["collections/museum"]);
});

test("selecting every child one by one auto-selects the parent", () => {
  let selected = [];
  for (const slug of ["collections/geodesie", "collections/archive"])
    selected = toggleCollection(graph, selected, slug);
  assert.ok(selected.includes("collections/central"));
  assert.deepEqual(selectionChips(graph, selected), ["collections/central"]);
});

test("checking a partial parent selects all of it", () => {
  const partial = deselectCollection(graph, selectCollection(graph, [], "collections/museum"), "collections/maps");
  assert.equal(selectionState(graph, new Set(partial), "collections/museum"), "some");
  assert.deepEqual(new Set(toggleCollection(graph, partial, "collections/museum")), new Set(all("collections/museum")));
});

test("shared URLs with only a parent expand to the complete set, and unknown values are kept", () => {
  const selected = normalizeSelection(graph, ["collections/geodesie", "collections/elsewhere"]);
  assert.deepEqual(selected, [
    "collections/geodesie",
    "collections/instruments",
    "collections/theodolites",
    "collections/levels",
    "collections/maps",
    "collections/elsewhere",
  ]);
  assert.deepEqual(selectionChips(graph, selected), ["collections/geodesie", "collections/elsewhere"]);
  // A shared collection deselected under one parent is deselected everywhere.
  const both = normalizeSelection(graph, ["collections/museum", "collections/central"]);
  const next = deselectCollection(graph, both, "collections/maps");
  assert.equal(next.includes("collections/museum"), false);
  assert.equal(next.includes("collections/central"), false);
  assert.deepEqual(selectionChips(graph, next), [
    "collections/instruments",
    "collections/minerals",
    "collections/archive",
  ]);
});

test("cyclic data does not loop", () => {
  const a = node("collections/a");
  const b = node("collections/b", a);
  a.children.push(b);
  const cyclic = collectionGraph([a]);
  assert.deepEqual(new Set(selectCollection(cyclic, [], "collections/a")), new Set(["collections/a", "collections/b"]));
  assert.deepEqual(deselectCollection(cyclic, ["collections/a", "collections/b"], "collections/b"), []);
});
