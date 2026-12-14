import {
  exhibitionsCollection,
  illustrationsCollection,
  searchYear,
} from "../iiif/helpers/search-fields.js";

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

export function prepareManifestDocuments(records, parents) {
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

export function preparePublicationDocuments(publications, parents) {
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
    let thumbnail;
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
      thumbnail ||= publication.image;
    }

    return {
      id: `publications/${id}`,
      slug: `publications/${id}`,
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
