import type { InternationalString } from "@iiif/presentation-3";

// This is the code for configuring facets.
export const facetConfig = {
  fields: ["pageType", "collectionSlugs", "objectType", "year"],

  exclude: ["format"],

  order: ["exampleOfWork", "material"],

  metadata: {
    date: { label: { en: ["Date"], nl: ["Datering"] } },
    contributor: { label: { en: ["Maker"], nl: ["Maker"] } },
    exampleOfWork: {
      label: { en: ["Object name"], nl: ["Objectnaam"] },
    },
    material: {
      label: { en: ["Material"], nl: ["Materiaal"] },
      interactive: true,
    },
  } as Record<string, { label: InternationalString; interactive?: boolean }>,
};
