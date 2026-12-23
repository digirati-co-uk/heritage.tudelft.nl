import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { open } from "sqlite";
import sqlite3 from "sqlite3";
import { flatManifests } from "../scripts/flat-manifests.js";

const read = async (path) =>
  JSON.parse(
    await readFile(new URL(`../build/${path}`, import.meta.url), "utf8"),
  );
const root = await read("collection.json");
const featured = await read("featured/collection.json");
const collectionSlugs = (collection) => collection.items.map((item) => item["hss:slug"]);
assert.ok(featured.items.length > 0, "Expected featured collections");
assert.deepEqual(collectionSlugs(root), collectionSlugs(featured), "Public index and featured order differ");
for (const section of featured.items) {
  assert.equal(section.type, "Collection");
  const slug = section["hss:slug"];
  const page = await read(`${slug}/collection.json`);
  assert.deepEqual(collectionSlugs(section), collectionSlugs(page), `Incomplete featured section: ${slug}`);
}
const manifests = await read("manifests/collection.json");
assert.ok(manifests.items.length > 0);
const slugs = manifests.items.map((item) => item["hss:slug"]);
assert.equal(new Set(slugs).size, slugs.length);
const records = (
  await readFile(
    new URL("../build/meta/search/manifests.jsonl", import.meta.url),
    "utf8",
  )
)
  .trim()
  .split("\n")
  .map(JSON.parse);
// Check the actual export, including empty leaves and levels beyond the featured cards.
const source = new URL("../manifests/collective-access/collections/", import.meta.url);
const site = await read("collections/site/collection.json");
const snippets = new Map(site.items.map((item) => [item["hss:slug"], item]));
const indexed = new Map(records.map((record) => [record.slug, record]));
// Recursive thumbnails are selected after extraction. Search must publish the
// same cover as the finished collection, even for deeply nested collections.
for (const [slug, record] of indexed) {
  if (record.type !== "Collection") continue;
  const collection = await read(`${slug}/collection.json`);
  assert.equal(record.thumbnail, collection.thumbnail?.[0]?.id, slug);
}
const parentBySlug = new Map();
const sourceSlugs = [];
for (const file of await readdir(source)) {
  if (!file.endsWith(".json")) continue;
  const collection = JSON.parse(await readFile(new URL(file, source), "utf8"));
  const slug = flatManifests.rewrite(file.slice(0, -5), collection);
  sourceSlugs.push(slug);
  const page = await read(`${slug}/collection.json`);
  const children = collection.items.map((item) => {
    const child = flatManifests.rewrite(new URL(item.id).pathname.slice(0, -5), item);
    if (item.type === "Collection") parentBySlug.set(child, slug);
    return child;
  });
  assert.deepEqual(collectionSlugs(page).sort(), children.sort(), `Missing members in ${slug}`);
}
for (const slug of sourceSlugs) {
  assert.ok(indexed.has(slug), `Missing search record for ${slug}`);
  const parent = parentBySlug.get(slug);
  if (parent) {
    assert.equal(snippets.get(slug)?.partOf?.at(-1)?.["hss:slug"], parent, slug);
  } else {
    assert.ok(collectionSlugs(featured).includes(slug), `Unfeatured CollectiveAccess root: ${slug}`);
  }
}
const manifestRecords = new Map(
  records
    .filter((record) => record.type === "Manifest")
    .map((record) => [record.slug, record]),
);
for (const slug of slugs) {
  const [manifest, meta] = await Promise.all([
    read(`${slug}/manifest.json`),
    read(`${slug}/meta.json`),
  ]);
  assert.equal(manifest["hss:slug"], slug);
  assert.equal(meta["hss:runtime"].saveToDisk, true);
  assert.ok(manifestRecords.has(slug), `Missing search record: ${slug}`);
  if (meta.thumbnail?.id)
    assert.equal(manifestRecords.get(slug).thumbnail, meta.thumbnail.id, slug);
}
for (const path of [
  "collections/site/collection.json",
  "collections/exhibitions/collection.json",
]) {
  const collection = await read(path);
  assert.ok(collection.items.length > 0, path);
  for (const item of collection.items)
    assert.ok(item["hss:slug"], `Missing item slug in ${path}`);
}
for (const file of ["related-objects.json", "image-service-links.json"]) {
  const mapping = await read(`meta/${file}`);
  for (const [slug, links] of Object.entries(mapping)) {
    assert.ok(manifestRecords.has(slug), `${file}: ${slug}`);
    for (const link of links)
      assert.ok(
        manifestRecords.has(typeof link === "string" ? link : link.slug),
        file,
      );
  }
}
const db = await open({
  filename: new URL("../build/meta/manifests.db", import.meta.url).pathname,
  driver: sqlite3.Database,
  mode: sqlite3.OPEN_READONLY,
});
const rows = await db.all("SELECT slug FROM manifests");
await db.close();
for (const row of rows)
  assert.ok(manifestRecords.has(row.slug), `Stale SQLite row: ${row.slug}`);
console.log(
  `Verified ${slugs.length} manifests, search records, collection links, related objects, and SQLite output.`,
);
