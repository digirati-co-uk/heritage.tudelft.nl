import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCollectionParents,
  prepareManifestDocuments,
  preparePublicationDocuments,
} from "../search-indexing.mjs";

const manifest = (id, fields = {}) => ({
  id,
  type: "Manifest",
  slug: `manifests/${id}`,
  ...fields,
});
const collection = (slug, items) => ({
  "hss:slug": slug,
  items: items.map((linkedSlug) => ({ "hss:slug": linkedSlug })),
});

test("index expands multiple memberships and preserves the display breadcrumb", () => {
  const partOf = [
    { "hss:slug": "featured" },
    { "hss:slug": "collections/museum", label: { en: ["Museum"] }, background: "#123456" },
  ];
  const records = [
    manifest("sample", { partOf, background: "#123456", collectionSlugs: ["collections/museum"] }),
    manifest("illustration-only", { collections: ["collections/illustrations"] }),
    manifest("exhibit", { collections: ["collections/exhibitions"] }),
    { id: "illustrations", type: "Collection", slug: "collections/illustrations" },
    { id: "archive", type: "Collection", slug: "collections/archive" },
  ];
  const parents = createCollectionParents(records, [
    collection("collections/museum", ["manifests/sample"]),
    collection("collections/archive", ["manifests/sample"]),
    collection("collections/department", ["collections/archive"]),
    collection("collections/illustrations", ["manifests/sample", "manifests/illustration-only"]),
  ]);
  const { documents, excludedIds } = prepareManifestDocuments(records, parents);
  assert.deepEqual(excludedIds, ["illustration-only", "illustrations"]);
  const [object, exhibit, archive] = documents;
  assert.equal(object.type, "Object");
  assert.equal(object.pageType, "Object");
  assert.equal(object.slug, "objects/sample");
  assert.deepEqual(object.collectionSlugs, ["collections/museum", "collections/archive", "collections/department"]);
  assert.deepEqual(object.partOf, partOf);
  assert.equal(object.background, "#123456");
  assert.equal(exhibit.pageType, "Exhibition");
  assert.equal(exhibit.slug, "exhibitions/exhibit");
  assert.equal(archive.pageType, "Collection");
  assert.deepEqual(archive.collectionSlugs, ["collections/archive", "collections/department"]);
});

test("publication translations share a document with editorial memberships and a language fallback", () => {
  const parents = createCollectionParents([], [
    collection("collections/museum", ["collections/archive"]),
  ]);
  const documents = preparePublicationDocuments([
    {
      id: "example", lang: "nl", title: "Nederlands", date: "2018-04-02",
      image: "cover.jpg", description: "Beschrijving", body: { raw: "Nederlandse tekst" },
      relatedCollections: ["/collections/archive/"],
    },
    {
      id: "example", lang: "en", title: "English", body: { raw: "English text" },
      relatedCollections: ["collections/library"],
    },
    { id: "dutch-only", lang: "nl", title: "Alleen Nederlands" },
  ], parents);
  assert.equal(documents.length, 2);
  const [bilingual, dutch] = documents;
  assert.equal(bilingual.id, "publications/example");
  assert.equal(bilingual.slug, bilingual.id);
  assert.equal(bilingual.pageType, "Publication");
  assert.equal(bilingual.label, "English");
  assert.equal(bilingual.summary, "Beschrijving");
  assert.deepEqual(bilingual.full_label, { en: ["English"], nl: ["Nederlands"] });
  assert.deepEqual(bilingual.full_summary, { nl: ["Beschrijving"] });
  assert.match(bilingual.plaintext, /English text[\s\S]*Nederlands[\s\S]*Nederlandse tekst/);
  assert.equal(bilingual.year, 2018);
  assert.equal(bilingual.thumbnail, "cover.jpg");
  assert.deepEqual(bilingual.collectionSlugs, ["collections/library", "collections/archive", "collections/museum"]);
  assert.equal(dutch.label, "Alleen Nederlands");
  assert.deepEqual(dutch.full_label, { nl: ["Alleen Nederlands"] });
  assert.equal(dutch.year, undefined);
});

test("empty editorial collections remain searchable through their parent", () => {
  const slug = "collections/study";
  const record = {
    id: "study",
    slug,
    type: "Collection",
    totalItems: 0,
    thumbnail: "https://example.org/study.jpg",
  };
  const parents = createCollectionParents(
    [record],
    [collection("collections/department", [slug]), collection(slug, [])],
  );
  const { documents } = prepareManifestDocuments([record], parents);
  assert.equal(documents.length, 1);
  assert.equal(documents[0].thumbnail, record.thumbnail);
  assert.deepEqual(documents[0].collectionSlugs, [slug, "collections/department"]);
});
