import { getValue } from "@iiif/helpers";
// Delft-owned build step, migrated from iiif-hss.
import { extract } from "iiif-hss";
import {
  exhibitionsCollection,
  fullSummaryField,
  searchFacetFields,
  searchMetadata,
  searchMetadataText,
} from "../helpers/search-fields.js";

export const extractSearchRecord = extract(
  {
    id: "extract-search-record",
    name: "Extract Search record for Manifests and Collections",
    types: ["Manifest", "Collection"],
    search: {
      // The name of the index is `manifests`, this extraction hooks in and extends the index.
      manifests: {
        allIndices: true,
        schema: {
          enable_nested_fields: true,
          fields: [
            { name: "id", type: "string" },
            { name: "type", type: "string", facet: true }, // Special case in the UI.
            ...searchFacetFields,
            { name: "label", type: "string" },
            { name: "full_label", type: "object", optional: true },
            { name: "summary", type: "string", optional: true },
            fullSummaryField,
            {
              name: "collections",
              type: "string[]",
              facet: true,
              optional: true,
            },
            { name: "plaintext", type: "string", optional: true },
            { name: "slug", type: "string" },
            { name: "url", type: "string", optional: true },
            { name: "totalItems", type: "int32", optional: true },
            { name: "thumbnail", type: "string", index: false, optional: true },
          ],
        },
      },
    },
    async invalidate(manifest, api) {
      return true;
    },
  },
  async function handler(resource, api, config) {
    const id = resource.slug.replace("manifests/", "");
    const meta = await api.meta.value;
    const collections = meta.partOfCollections || [];
    const description = resource.vault?.get(resource.id) || api.resource;
    const plaintext = searchMetadataText(description.metadata);
    const pageType = resource.type === "Collection"
      ? "Collection"
      : collections.some((collection) => collection.slug === exhibitionsCollection)
        ? "Exhibition"
        : "Object";
    const { objectType, year } = searchMetadata(description.metadata, description.navDate);
    return {
      search: {
        indexes: ["manifests"],
        record: {
          id: btoa(id),
          type: resource.type,
          pageType,
          objectType: pageType === "Object" ? objectType : undefined,
          year,
          slug: resource.slug,
          label: getValue(description.label)?.trim() || "",
          full_label: description.label,
          summary: getValue(description.summary),
          full_summary: description.summary || undefined,
          thumbnail: meta.thumbnail?.id ?? (resource.type === "Collection" ? description.thumbnail?.[0]?.id : undefined),
          url: meta.url,
          plaintext,
          totalItems: meta.totalItems,
          collections: collections.map((c) => c.slug),
        },
      },
    };
  },
);
