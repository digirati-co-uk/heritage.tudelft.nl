import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { test } from "node:test";
import { builtInScripts, run, stores } from "../iiif.config.js";

for (const file of await readdir(new URL("../scripts/", import.meta.url))) {
  await import(new URL(`../scripts/${file}`, import.meta.url));
}
const registry = globalThis.__hss;
const steps = Object.values(registry).flat();

test("every configured step belongs to Delft or explicit builtInScripts, with valid ordering", () => {
  assert.ok(Array.isArray(builtInScripts), "builtInScripts should be an explicit allowlist");
  assert.deepEqual(builtInScripts, [
    "collection-item-order",
    "collection-thumbnail",
    "featured-part-of",
  ]);
  assert.equal(new Set(steps.map((step) => step.id)).size, steps.length);
  const builtInSet = new Set(builtInScripts);
  for (const step of steps) {
    assert.ok(
      !builtInSet.has(step.id),
      `Local script duplicates enabled built-in: ${step.id}`,
    );
  }
  for (const id of [
    ...run,
    ...Object.values(stores).flatMap((store) => store.run || []),
  ]) {
    assert.ok(
      steps.find((step) => step.id === id) || builtInSet.has(id),
      `Missing local or built-in script: ${id}`,
    );
  }
  const orderIdx = run.indexOf("collection-item-order");
  const thumbIdx = run.indexOf("collection-thumbnail");
  const partOfIdx = run.indexOf("featured-part-of");
  assert.ok(orderIdx !== -1 && thumbIdx !== -1 && partOfIdx !== -1);
  assert.ok(
    orderIdx < thumbIdx && thumbIdx < partOfIdx,
    "Finalizers must run in order: collection-item-order -> collection-thumbnail -> featured-part-of",
  );
});

test("search and related-object extraction handle absent metadata", async () => {
  const resource = { type: "Manifest", label: { en: ["Example"] } };
  const api = {
    resource,
    meta: { value: Promise.resolve({ thumbnail: { id: "image.jpg" } }) },
  };
  const search = steps.find((step) => step.id === "extract-search-record");
  const result = await search.handler(
    { slug: "manifests/example", type: "Manifest" },
    api,
    {},
  );
  assert.equal(result.search.record.pageType, "Object");
  assert.equal(result.search.record.objectType, undefined);
  assert.equal(result.search.record.year, undefined);
  assert.equal(result.search.record.plaintext, "");
  assert.equal(result.search.record.thumbnail, "image.jpg");
  const related = steps.find((step) => step.id === "delft-related");
  assert.deepEqual(await related.handler({}, api, {}), {});
});

test("search records keep an empty string when a title is unavailable", async () => {
  const search = steps.find((step) => step.id === "extract-search-record");
  for (const label of [undefined, {}, { nl: ["  "] }]) {
    const result = await search.handler(
      { slug: "manifests/untitled", type: "Manifest" },
      { resource: { label }, meta: { value: Promise.resolve({}) } },
    );
    assert.equal(result.search.record.label, "");
  }
});

test("search facets combine translated object metadata and choose a year for source dates", async () => {
  const search = steps.find((step) => step.id === "extract-search-record");
  const runSearch = async (metadata, { collections = [], navDate, type = "Manifest" } = {}) => {
    const result = await search.handler(
      { slug: "manifests/example", type },
      {
        resource: { label: { en: ["Example"] }, metadata, navDate },
        meta: { value: Promise.resolve({ partOfCollections: collections }) },
      },
    );
    return result.search.record;
  };
  const metadata = [
    { label: { nl: ["Objectnaam"] }, value: { nl: ["  schilderij "], en: ["Painting"] } },
    { label: { nl: ["Formaat"], en: ["Format"] }, value: { none: ["Painting", "Image"] } },
    { label: { en: ["Inventory number"] }, value: { en: ["1850"] } },
    { label: { nl: ["Datering"] }, value: { nl: ["1875 – 1900"] } },
  ];
  const object = await runSearch(metadata, { navDate: "1900-01-01T00:00:00Z" });
  assert.deepEqual(object.objectType, ["schilderij", "Painting", "Image"]);
  assert.equal(object.year, 1875);

  const exhibition = await runSearch(
    [{ label: { nl: ["Datum expeditie"] }, value: { nl: ["02/05/1971 - 15/05/1971"] } }],
    { collections: [{ slug: "collections/exhibitions" }] },
  );
  assert.equal(exhibition.pageType, "Exhibition");
  assert.equal(exhibition.year, 1971);

  const collection = await runSearch([], { type: "Collection", navDate: "1980-01-01T00:00:00Z" });
  assert.equal(collection.pageType, "Collection");
  assert.equal(collection.year, 1980);
  const unknown = await runSearch([
    { label: { en: ["Year"] }, value: { en: ["unknown"] } },
    { label: { en: ["Inventory number"] }, value: { en: ["1950"] } },
  ]);
  assert.equal(unknown.year, undefined);
});

test("runtime hints omit local filesystem paths", async () => {
  const step = steps.find((step) => step.id === "extract-runtime-hints");
  const result = await step.handler({
    type: "Manifest",
    source: { type: "disk", path: "/private/example.json" },
  });
  assert.deepEqual(result.meta["hss:runtime"], {
    type: "Manifest",
    source: { type: "disk" },
    saveToDisk: true,
  });
});

test("shared image links preserve repeated canvases across DLCS URL variants and clear stale links", async () => {
  const step = steps.find(({ id }) => id === "delft-image-source");
  const files = {};
  const api = { build: { metaFiles: { saveJson: async (path, data) => { files[path] = data; } } } };
  const object = [{ id: "https://dlc.services/iiif-img/v2/7/1/a/", canvasId: "original" }];
  await step.collect({
    object,
    exhibition: [
      { id: "https://dlc.services/thumbs/v3/7/1/a", canvasId: "first" },
      { id: "https://dlc.services/iiif-img/7/1/a", canvasId: "first" },
      { id: "https://dlc.services/thumbs/7/1/a", canvasId: "second" },
    ],
  }, api);
  const links = files["image-service-links.json"];
  assert.deepEqual(links.object.map((link) => link.targetCanvasId), ["first", "second"]);
  assert.deepEqual(links.exhibition.map((link) => link.canvasId), ["first", "second"]);
  assert.ok(links.exhibition.every((link) => link.slug === "object" && link.targetCanvasId === "original"));
  await step.collect({ object }, api);
  assert.deepEqual(files["image-service-links.json"], {});
});
