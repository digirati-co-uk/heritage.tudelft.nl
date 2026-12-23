import { afterEach, mock, spyOn, test } from "bun:test";
import assert from "node:assert/strict";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  getExhibitionCollectionSlugs,
  getPublicationCollectionSlugs,
  getRelatedCollectionLinks,
  getRelatedExhibitions,
  getRelatedPublications,
} from "../src/helpers/collection-relationships";
import { IIIF_URL } from "../src/iiif";
import messages from "../translations/nl.json";

const empty = {
  id: "https://example.org/empty",
  type: "Collection",
  "hss:slug": "collections/empty",
  label: { nl: ["Lege collectie"] },
  items: [],
};
const nested = {
  id: "https://example.org/nested",
  type: "Collection",
  "hss:slug": "collections/nested",
  label: { en: ["Nested collection"], nl: ["Deelcollectie"] },
  items: [empty],
};
const mixed = {
  id: "https://example.org/mixed",
  type: "Collection",
  "hss:slug": "collections/mixed",
  label: { en: ["Mixed collection"], nl: ["Gemengde collectie"] },
  items: [
    nested,
    { id: "https://example.org/manifest", type: "Manifest", "hss:slug": "manifests/object", label: { nl: ["Object"] } },
  ],
};
const exhibition = {
  intlLabel: { en: ["Exhibition title"], nl: ["Tentoonstellingstitel"] },
  intlSummary: { en: ["<p>Exhibition summary</p>"] },
  thumbnail: { id: "https://example.org/exhibition.jpg" },
  partOfCollections: [{ slug: "collections/exhibitions" }],
};
const exhibitions = {
  example: [empty["hss:slug"], mixed["hss:slug"], mixed["hss:slug"], "collections/missing"],
  other: [nested["hss:slug"]],
  missing: [mixed["hss:slug"]],
  object: [mixed["hss:slug"]],
};
const publications = [
  { id: "example", lang: "nl", title: "Publicatietitel", relatedCollections: [mixed["hss:slug"]] },
  { id: "example", lang: "en", title: "Publication title", hero: "/hero.jpg", image: "/cover.jpg", date: "2026-01-14" },
  {
    id: "fallback",
    lang: "nl",
    title: "Zonder vertaling",
    relatedCollections: [mixed["hss:slug"], nested["hss:slug"]],
  },
];

function mockIiif() {
  const files = new Map([
    ...[empty, nested, mixed].map((collection) => [`${collection["hss:slug"]}/collection.json`, collection]),
    ["manifests/example/meta.json", exhibition],
    ["manifests/other/meta.json", { ...exhibition, intlLabel: { nl: ["Andere tentoonstelling"] } }],
    ["manifests/object/meta.json", { ...exhibition, partOfCollections: [{ slug: nested["hss:slug"] }] }],
  ]);
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    assert.ok(url.startsWith(IIIF_URL));
    const path = url.slice(IIIF_URL.length);
    requests.push(path);
    return files.has(path) ? Response.json(files.get(path)) : new Response(null, { status: 404 });
  });
  return requests;
}

afterEach(() => mock.restore());

test("publications share links across translations and keep the current-language card and fallbacks", () => {
  const related = getRelatedPublications(publications, mixed["hss:slug"], "en");
  assert.deepEqual(
    related.map(({ href, title }) => [href, title]),
    [
      ["/publications/example", "Publication title"],
      ["/publications/fallback", "Zonder vertaling"],
    ],
  );
  assert.equal(related[0].image, "/hero.jpg");
  assert.equal(related[0].date, "2026-01-14");
  assert.equal(getRelatedPublications(publications, mixed["hss:slug"], "nl")[0].title, "Publicatietitel");
  assert.deepEqual(getRelatedPublications(publications, empty["hss:slug"], "en"), []);
  assert.deepEqual(getPublicationCollectionSlugs(publications, "example"), [mixed["hss:slug"]]);
});

test("exhibitions resolve for empty, nested and mixed collections by their own slugs", async () => {
  const requests = mockIiif();
  assert.deepEqual(await getRelatedExhibitions(mixed["hss:slug"], "nl", exhibitions), [
    {
      href: "/exhibitions/example",
      title: "Tentoonstellingstitel",
      description: "<p>Exhibition summary</p>",
      image: "https://example.org/exhibition.jpg",
    },
  ]);
  assert.deepEqual(requests, [
    "manifests/example/meta.json",
    "manifests/missing/meta.json",
    "manifests/object/meta.json",
  ]);
  assert.equal((await getRelatedExhibitions(nested["hss:slug"], "en", exhibitions))[0].title, "Andere tentoonstelling");
  assert.equal((await getRelatedExhibitions(empty["hss:slug"], "en", exhibitions))[0].title, "Exhibition title");
  requests.length = 0;
  assert.deepEqual(await getRelatedExhibitions("collections/unrelated", "en", exhibitions), []);
  assert.deepEqual(requests, []);
});

test("reciprocal links resolve and localise existing collections once", async () => {
  const requests = mockIiif();
  const links = await getRelatedCollectionLinks(getExhibitionCollectionSlugs("example", exhibitions), "en");
  assert.deepEqual(links, [
    { href: "/collections/empty", title: "Lege collectie" },
    { href: "/collections/mixed", title: "Mixed collection" },
  ]);
  assert.deepEqual(requests, [
    "collections/empty/collection.json",
    "collections/mixed/collection.json",
    "collections/missing/collection.json",
  ]);
  assert.deepEqual(await getRelatedCollectionLinks(getPublicationCollectionSlugs(publications, "example"), "nl"), [
    { href: "/collections/mixed", title: "Gemengde collectie" },
  ]);
  assert.deepEqual(getExhibitionCollectionSlugs("constructor", exhibitions), []);
});

test("collection pages show related links and cards above their own objects and subcollections", async () => {
  mockIiif();
  const locale = "nl";
  mock.module("next-intl/server", () => ({
    getLocale: async () => locale,
    getTranslations: async () => createTranslator({ locale, messages, timeZone: "UTC" }),
  }));
  mock.module("contentlayer/generated", () => ({ allPublications: publications }));
  mock.module("../src/exhibition-collections.json", () => ({ default: exhibitions }));
  const { CollectionPage2 } = await import("../src/components/pages/CollectionPage2");

  async function renderCollection(collection) {
    const page = await CollectionPage2({ collection, slug: collection["hss:slug"], hasCover: false });
    return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale, messages, timeZone: "UTC" }, page));
  }

  const mixedPage = await renderCollection(mixed);
  const sidebar = mixedPage.match(/<nav aria-label="Gerelateerd"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(sidebar);
  for (const path of ["publications/example", "exhibitions/example"]) {
    assert.ok(sidebar.includes(`href="/nl/${path}"`));
    assert.equal(mixedPage.split(`href="/nl/${path}"`).length - 1, 2);
  }
  assert.match(mixedPage, /<p class="line-clamp-3">Exhibition summary<\/p>/);
  assert.match(
    mixedPage,
    /id="related-exhibitions"[\s\S]*href="\/nl\/collections\/nested"[\s\S]*href="\/nl\/objects\/object"/,
  );

  const nestedPage = await renderCollection(nested);
  assert.match(nestedPage, /href="\/nl\/exhibitions\/other"[\s\S]*href="\/nl\/collections\/empty"/);
  assert.doesNotMatch(nestedPage, /href="\/nl\/exhibitions\/example"/);

  const emptyPage = await renderCollection(empty);
  assert.match(emptyPage, /href="\/nl\/exhibitions\/example"/);
  assert.doesNotMatch(emptyPage, /id="collection-objects"|id="related-publications"/);

  const unrelatedPage = await renderCollection({ ...empty, "hss:slug": "collections/unrelated" });
  assert.doesNotMatch(unrelatedPage, /aria-label="Gerelateerd"|id="related-(publications|exhibitions)"/);
});
