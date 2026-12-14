export const searchFacetFields = [
  { name: "pageType", type: "string", facet: true, optional: true },
  { name: "objectType", type: "string[]", facet: true, optional: true },
  { name: "year", type: "int32", facet: true, optional: true },
  { name: "collectionSlugs", type: "string[]", facet: true, optional: true },
];

export const fullSummaryField = {
  name: "full_summary",
  type: "object",
  index: false,
  optional: true,
};

export const exhibitionsCollection = "collections/exhibitions";
export const illustrationsCollection = "collections/illustrations";

const objectTypeLabels = new Set(["object name", "objectnaam", "format", "formaat"]);
const primaryDateLabels = new Set(["year", "jaar", "date", "datum", "dating", "datering"]);
const secondaryDateLabels = new Set([
  "jaargang",
  "publication date",
  "datum publicatie",
  "expedition dates",
  "datum expeditie",
  "data expeditie",
  "report date",
  "datum rapport",
]);

/** @param {unknown} value */
export function searchYear(value) {
  if (typeof value !== "string") return undefined;
  // One year per record. For a range, use the first year written in the source.
  const match = value.match(/(?<!\d)\d{4}(?!\d)/);
  return match ? Number(match[0]) || undefined : undefined;
}

function texts(languageMap) {
  return Object.values(languageMap || {})
    .flat()
    .filter((value) => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
}

export function searchMetadataText(metadata) {
  // Typesense only returns a short window around a match. Keep values together
  // so translated field names don't push the object's details out of the snippet.
  const values = new Set();
  const labels = new Set();
  for (const { label, value } of metadata || []) {
    for (const text of texts(value)) values.add(text);
    for (const text of texts(label)) labels.add(text);
  }
  return [...values, ...labels].join(" ");
}

export function searchMetadata(metadata, navDate) {
  const objectTypes = new Map();
  let primaryYear;
  let secondaryYear;
  for (const item of metadata || []) {
    const labels = texts(item.label).map((label) => label.toLowerCase());
    const values = texts(item.value);
    if (labels.some((label) => objectTypeLabels.has(label))) {
      for (const value of values) {
        const key = value.normalize("NFC").toLowerCase();
        if (!objectTypes.has(key)) objectTypes.set(key, value);
      }
    }
    if (labels.some((label) => primaryDateLabels.has(label))) {
      primaryYear ??= values.map(searchYear).find((year) => year !== undefined);
    }
    if (labels.some((label) => secondaryDateLabels.has(label))) {
      secondaryYear ??= values.map(searchYear).find((year) => year !== undefined);
    }
  }
  return {
    objectType: objectTypes.size ? [...objectTypes.values()] : undefined,
    year: primaryYear ?? secondaryYear ?? searchYear(navDate),
  };
}
