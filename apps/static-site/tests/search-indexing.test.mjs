import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCollectionParents,
  documentIds,
  planStaleDocuments,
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

test("cleanup is bounded by the original index size and retains existing documents", () => {
  const indexed = new Set(Array.from({ length: 20 }, (_, i) => `id-${i}`));
  const expected = new Set([...indexed].slice(0, 18));
  assert.deepEqual(planStaleDocuments(indexed, expected), ["id-18", "id-19"]);
  expected.delete("id-17");
  for (let i = 0; i < 100; i++) expected.add(`new-${i}`);
  assert.throws(() => planStaleDocuments(indexed, expected), /remove 3 of 20/);
  assert.throws(() => planStaleDocuments(new Set(["old"]), new Set(["new"])), /retained/);
  const large = new Set(Array.from({ length: 2000 }, (_, i) => `id-${i}`));
  assert.throws(() => planStaleDocuments(large, new Set([...large].slice(101))), /limit 100/);
  assert.deepEqual(planStaleDocuments(new Set(), expected), []);
});

test("duplicate or invalid IDs cannot form an index or deletion snapshot", () => {
  assert.deepEqual(documentIds([{ id: "object" }, { id: "publications/article" }]),
    new Set(["object", "publications/article"]));
  assert.throws(() => documentIds([{ id: "object" }, { id: "object" }]), /unique IDs/);
  assert.throws(() => documentIds([{ id: "" }]), /unique IDs/);
});

test("editorial exhibitions match collection and ancestor searches without changing their original path", () => {
  const exhibition = {
    id: "exhibition",
    type: "Manifest",
    slug: "manifests/exhibition",
    collections: ["collections/exhibitions"],
  };
  const object = { id: "object", type: "Manifest", slug: "manifests/object" };
  const parents = createCollectionParents([exhibition, object], [
    { "hss:slug": "collections/museum", items: [{ "hss:slug": "collections/cabinet" }] },
  ]);
  const { documents } = prepareManifestDocuments([exhibition, object], parents, {
    exhibition: ["collections/cabinet", "collections/museum"],
    object: ["collections/cabinet"],
  });
  assert.deepEqual(documents[0].collectionSlugs, ["collections/exhibitions", "collections/cabinet", "collections/museum"]);
  assert.equal(documents[0].slug, "exhibitions/exhibition");
  assert.deepEqual(documents[1].collectionSlugs, []);
});

test("publication covers prefer overrides, then either language's cover, then the first usable illustration", () => {
  const article = { id: "story", title: "Story", lang: "en", referencedIIIF: ["manifests/missing", "manifests/picture"] };
  const records = [{ slug: "manifests/picture", thumbnail: "picture.jpg", collections: ["collections/illustrations"] }];
  const cover = (translations, overrides) => preparePublicationDocuments(translations, new Map(), records, overrides)[0].thumbnail;
  assert.equal(cover([article]), "picture.jpg");
  const translated = { ...article, lang: "nl", image: "cover.jpg" };
  assert.equal(cover([article, translated]), "cover.jpg");
  assert.equal(cover([translated], { "publications/story": "override.jpg" }), "override.jpg");
  assert.equal(cover([{ ...article, referencedIIIF: [] }]), undefined);
});
