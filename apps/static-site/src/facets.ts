import type { InternationalString } from "@iiif/presentation-3";

// This is the code for configuring facets.
export const facetConfig = {
  fields: ["pageType", "collectionSlugs", "objectType", "year"],

  exclude: ["contributor"],

  order: ["exampleOfWork", "material"],

  metadata: {
    date: { label: { en: ["Date"], nl: ["Datering"] } },
    format: { label: { en: ["Format"], nl: ["Formaat"] } },
    exampleOfWork: {
      label: { en: ["Object name"], nl: ["Objectnaam"] },
    },
    material: {
      label: { en: ["Material"], nl: ["Materiaal"] },
      interactive: true,
    },
  } as Record<string, { label: InternationalString; interactive?: boolean }>,
};
