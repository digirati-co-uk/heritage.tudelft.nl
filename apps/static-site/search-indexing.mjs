import { thumbnailOverrides } from "../iiif/helpers/thumbnail-overrides.js";
import { thumbnailUrl } from "../iiif/helpers/thumbnails.js";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import {
  exhibitionsCollection,
  illustrationsCollection,
  searchYear,
} from "../iiif/helpers/search-fields.js";

export function parseJsonLines(data) {
  return data.split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line));
}

export function documentIds(documents) {
  const ids = new Set();
  for (const { id } of documents) {
    if (typeof id !== "string" || !id.trim() || ids.has(id)) {
      throw new Error(`Search documents must have non-empty, unique IDs. Invalid ID: ${id}`);
    }
    ids.add(id);
  }
  return ids;
}

export function planStaleDocuments(indexed, expected) {
  const stale = [...indexed].filter((id) => !expected.has(id));
  const limit = Math.min(100, Math.ceil(indexed.size * 0.1));
  if (stale.length && (stale.length > limit || stale.length === indexed.size)) {
    throw new Error(
      `Refusing to remove ${stale.length} of ${indexed.size} existing search documents (limit ${limit}, with at least one existing ID retained). Verify the source or rebuild into a new collection.`,
    );
  }
  return stale;
}

export async function readCompleteIIIFIndex(directory) {
  const marker = JSON.parse(await readFile(join(directory, "meta/build.json"), "utf8"));
  if (marker.mode !== "full" || !marker.completedAt || !Array.isArray(marker.files)) {
    throw new Error("Search indexing requires a completed full IIIF build.");
  }

  const inventory = new Map(marker.files.map((file) => [file.path, file]));
  const readVerified = async (path) => {
    const contents = await readFile(join(directory, path));
    const file = inventory.get(path);
    if (file?.bytes !== contents.length || file.sha256 !== createHash("sha256").update(contents).digest("hex")) {
      throw new Error(`IIIF output ${path} does not match meta/build.json. Run a full IIIF build again.`);
    }
    return contents.toString("utf8");
  };
  const [schemaJson, recordsJsonl, manifestsJson] = await Promise.all([
    readVerified("meta/search/manifests.schema.json"),
    readVerified("meta/search/manifests.jsonl"),
    readVerified("manifests/collection.json"),
  ]);

  const records = parseJsonLines(recordsJsonl);
  documentIds(records);
  const manifestSlugs = new Set();
  const collectionSlugs = new Set();
  for (const { type, slug } of records) {
    const parts = typeof slug === "string" ? slug.split("/") : [];
    if (!parts.length || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\"))) {
      throw new Error(`Invalid IIIF search record slug: ${slug}`);
    }
    const slugs = type === "Manifest" ? manifestSlugs : type === "Collection" ? collectionSlugs : null;
    if (!slugs || slugs.has(slug)) throw new Error(`Unexpected or duplicate IIIF search record: ${slug}`);
    slugs.add(slug);
  }
  const manifests = JSON.parse(manifestsJson).items;
  const listedSlugs = Array.isArray(manifests)
    ? new Set(manifests.map((item) => item["hss:slug"]))
    : new Set();
  if (!manifestSlugs.size || manifestSlugs.size !== marker.resources?.manifests ||
      manifests?.length !== manifestSlugs.size || listedSlugs.size !== manifestSlugs.size ||
      [...listedSlugs].some((slug) => !manifestSlugs.has(slug))) {
    throw new Error("Search records do not cover the full IIIF manifest list.");
  }

  const collections = await Promise.all([...collectionSlugs].map(async (slug) =>
    JSON.parse(await readVerified(`${slug}/collection.json`)),
  ));
  return { schema: JSON.parse(schemaJson), records, collections };
}

export async function readCompletePublications(directory) {
  const contentDirectory = join(directory, "content");
  const sources = await readdir(contentDirectory, { recursive: true, withFileTypes: true });
  const paths = new Set(sources
    .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
    .map((entry) => relative(contentDirectory, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .filter((path) => path.startsWith("publications/")));
  const publicationsPath = join(directory, ".contentlayer/generated/Publication/_index.json");
  let publications;
  try {
    publications = JSON.parse(await readFile(publicationsPath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" && paths.size === 0) return [];
    throw new Error("Could not read generated publications. Run pnpm build:content.", { cause: error });
  }

  if (!Array.isArray(publications) || publications.length !== paths.size ||
      publications.some((entry) => !entry?.id || !entry.lang || !entry.title || !paths.delete(entry._id))) {
    throw new Error("Generated publications do not match the publication sources. Run pnpm build:content.");
  }
  return publications;
}

/**
 * Find every parent instead of using a result's single display breadcrumb.
 * Generated collection items also describe memberships outside the featured tree.
 */
export function createCollectionParents(records, collections) {
  const parents = new Map();
  const addParent = (slug, parent) => {
    if (!slug || !parent?.startsWith("collections/") || slug === parent) return;
    if (!parents.has(slug)) parents.set(slug, new Set());
    parents.get(slug).add(parent);
  };

  for (const record of records) {
    for (const parent of record.collections || []) addParent(record.slug, parent);
    for (const parent of record.collectionSlugs || []) addParent(record.slug, parent);
    for (const parent of record.partOf || []) addParent(record.slug, parent["hss:slug"]);
  }
  for (const collection of collections) {
    for (const item of collection.items || []) {
      addParent(item["hss:slug"], collection["hss:slug"]);
    }
  }
  return parents;
}

function expandMemberships(slugs, parents) {
  const memberships = new Set(slugs);
  const pending = [...memberships];
  while (pending.length) {
    for (const parent of parents.get(pending.pop()) || []) {
      if (memberships.has(parent)) continue;
      memberships.add(parent);
      pending.push(parent);
    }
  }
  return [...memberships];
}

export function prepareManifestDocuments(records, parents, exhibitionCollections = {}) {
  const documents = [];
  const excludedIds = [];
  for (const record of records) {
    const isCollection = record.type === "Collection";
    const collectionSlugs = expandMemberships(
      [...(record.collectionSlugs || []), record.slug],
      parents,
    ).filter((slug) => slug.startsWith("collections/"));
    const pageType = isCollection
      ? "Collection"
      : record.pageType === "Exhibition" || collectionSlugs.includes(exhibitionsCollection)
        ? "Exhibition"
        : "Object";
    if (pageType === "Exhibition") {
      const id = record.slug.replace(/^manifests\//, "");
      if (Object.hasOwn(exhibitionCollections, id)) {
        for (const slug of expandMemberships(exhibitionCollections[id], parents)) {
          if (slug.startsWith("collections/") && !collectionSlugs.includes(slug)) collectionSlugs.push(slug);
        }
      }
    }
    const includesIllustrations = collectionSlugs.includes(illustrationsCollection);
    const publicMemberships = collectionSlugs.filter((slug) => slug !== illustrationsCollection);
    if (
      record.slug === illustrationsCollection ||
      (pageType === "Object" && includesIllustrations && !publicMemberships.length)
    ) {
      excludedIds.push(record.id);
      continue;
    }

    const route = pageType === "Exhibition" ? "exhibitions/" : "objects/";
    documents.push({
      ...record,
      slug: isCollection ? record.slug : record.slug.replace(/^manifests\//, route),
      pageType,
      type: pageType,
      collectionSlugs: publicMemberships,
    });
  }
  return { documents, excludedIds };
}

export function preparePublicationDocuments(publications, parents, records = [], overrides = thumbnailOverrides) {
  // Keep illustration-only manifests available as covers even though they are
  // deliberately excluded from public search results. No remote requests.
  const images = new Map(records.filter(record => record.thumbnail).map(record => [record.slug, record.thumbnail]));
  const byId = new Map();
  for (const publication of publications) {
    if (!byId.has(publication.id)) byId.set(publication.id, []);
    byId.get(publication.id).push(publication);
  }

  return Array.from(byId, ([id, translations]) => {
    const preferred = translations.find(({ lang }) => lang === "en") || translations[0];
    const ordered = [preferred, ...translations.filter((entry) => entry !== preferred)];
    const fullLabel = {};
    const fullSummary = {};
    const plaintext = new Set();
    const related = new Set();
    let year;
    const slug = `publications/${id}`;
    // Prefer an authored cover in either language over any automatic choice.
    // Contentlayer gives us the IIIF references in article order. Skip missing
    // sources and try the other translation before falling back to an icon.
    const explicit = ordered.find(entry => entry.image)?.image;
    const thumbnail = overrides[slug] || thumbnailUrl(explicit) || ordered
      .flatMap(entry => entry.referencedIIIF || [])
      .map(reference => images.get(reference))
      .find(Boolean);
    for (const publication of ordered) {
      fullLabel[publication.lang] = [publication.title];
      if (publication.description) fullSummary[publication.lang] = [publication.description];
      if (publication !== preferred) {
        plaintext.add(publication.title);
        if (publication.description) plaintext.add(publication.description);
      }
      if (publication.body?.raw) plaintext.add(publication.body.raw);
      for (const slug of publication.relatedCollections || []) {
        const trimmed = slug.trim().replace(/^\/+|\/+$/g, "");
        if (trimmed.startsWith("collections/")) related.add(trimmed);
      }
      year ??= searchYear(publication.date);
    }

    return {
      id: slug,
      slug,
      label: preferred.title,
      full_label: fullLabel,
      summary: preferred.description || Object.values(fullSummary)[0]?.[0],
      full_summary: Object.keys(fullSummary).length ? fullSummary : undefined,
      type: "Publication",
      pageType: "Publication",
      year,
      thumbnail,
      plaintext: [...plaintext].join("\n\n"),
      collectionSlugs: expandMemberships(related, parents).filter(
        (slug) => slug !== illustrationsCollection,
      ),
    };
  });
}
