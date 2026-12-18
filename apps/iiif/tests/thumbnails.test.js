import assert from "node:assert/strict";
import { test } from "node:test";
import { paintingCover, thumbnailUrl } from "../helpers/thumbnails.js";
import { thumbnailOverrides } from "../helpers/thumbnail-overrides.js";
import "../scripts/delft-collection-thumbnails.js";

const service = "https://dlc.services/iiif-img/v3/7/21/sample";
const expected = "https://dlc.services/thumbs/v3/7/21/sample/full/!1024,1024/0/default.jpg";

test("DLCS service and full image URLs use a supported size, without overwriting custom crops", () => {
  for (const url of [service, expected, service + "/full/max/0/default.jpg", service + "/full/1024,586/0/default.jpg"]) {
    assert.equal(thumbnailUrl(url), expected);
  }
  assert.equal(thumbnailUrl(service, 256), expected.replace("1024,1024", "400,400"));
  for (const url of [service + "/10,10,100,100/400,/0/default.jpg", expected + "?signed=true", "https://example.org/photo.jpg"]) {
    assert.equal(thumbnailUrl(url), url);
  }
});

test("painting fallbacks skip unsupported services and allow text-only exhibitions", () => {
  assert.equal(paintingCover([]), undefined);
  assert.equal(paintingCover([{ id: "https://example.org/service" }, { id: service }]), expected);
});

test("the recursive collection cover reaches search, with editorial overrides taking priority", () => {
  const { handler } = globalThis.__hss.collectionFinalizers.find(step => step.id === "delft-collection-thumbnails");
  const slug = "collections/example";
  const record = {};
  const api = { slug, searchRecords: new Map([[slug, record]]) };
  const collection = { thumbnail: [{ id: service, type: "Image" }] };
  handler(collection, api);
  assert.equal(record.thumbnail, expected);
  assert.equal(collection.thumbnail[0].id, expected);
  thumbnailOverrides[slug] = "https://example.org/cover.jpg";
  try {
    handler(collection, api);
    assert.equal(record.thumbnail, thumbnailOverrides[slug]);
    assert.equal(collection.thumbnail[0].id, record.thumbnail);
  } finally {
    delete thumbnailOverrides[slug];
  }
});
