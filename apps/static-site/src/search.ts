import { facetConfig } from "@/facets";
import TypesenseInstantSearchAdapter from "typesense-instantsearch-adapter";
import type { TypesenseInstantsearchAdapterOptions } from "typesense-instantsearch-adapter";
import { IIIF_URL } from "./iiif.client";

const TYPESENSE_API_KEY =
  process.env.NEXT_PUBLIC_TYPESENSE_API_KEY ||
  "8EOitKCMTbxUKPZNqUEoQS9M2RGvpkZS";
const TYPESENSE_HOST =
  process.env.NEXT_PUBLIC_TYPESENSE_HOST ||
  "63flhve71t2un5xgp.a1.typesense.net";
const TYPESENSE_PORT = process.env.NEXT_PUBLIC_TYPESENSE_PORT
  ? Number.parseInt(process.env.NEXT_PUBLIC_TYPESENSE_PORT)
  : 443;
const TYPESENSE_PROTOCOL =
  process.env.NEXT_PUBLIC_TYPESENSE_PROTOCOL || "https";
export const TYPESENSE_COLLECTION_NAME =
  process.env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME || "production-manifests";

export const typesenseServerConfig = {
  apiKey: TYPESENSE_API_KEY,
  nodes: [
    {
      host: TYPESENSE_HOST,
      port: TYPESENSE_PORT,
      protocol: TYPESENSE_PROTOCOL,
    },
  ],
};

const searchConfiguration: TypesenseInstantsearchAdapterOptions = {
  server: typesenseServerConfig,
  additionalSearchParameters: {},
};

const facetSupportCache = new Map<string, Promise<boolean>>();

// Temporary live-schema probe so initial deploys don't break `/search` before
// Typesense `production-manifests` is recreated with `collectionSlugs`.
// TODO: remove once production Typesense schema includes `collectionSlugs`.
function typesenseSupportsFacet(fieldName: string): Promise<boolean> {
  const cached = facetSupportCache.get(fieldName);
  if (cached) return cached;

  const probe = (async () => {
    const node = typesenseServerConfig.nodes[0];
    if (!node) return false;
    try {
      const url = `${node.protocol}://${node.host}:${node.port}/collections/${encodeURIComponent(
        TYPESENSE_COLLECTION_NAME,
      )}/documents/search?q=*&facet_by=${encodeURIComponent(fieldName)}&per_page=0`;
      const response = await fetch(url, {
        headers: { "X-TYPESENSE-API-KEY": TYPESENSE_API_KEY },
      });
      return response.ok;
    } catch {
      return false;
    }
  })();

  facetSupportCache.set(fieldName, probe);
  return probe;
}

export async function createTypesense() {
  const schemaResp = await fetch(
    `${IIIF_URL}meta/search/manifests.schema.json`,
  );
  if (!schemaResp.ok) {
    throw new Error(`Failed to load search schema (${schemaResp.status})`);
  }
  const manifestSchema: any = await schemaResp.json();

  const schemaHasCollectionSlugs = Boolean(
    manifestSchema.fields?.some(
      (field: any) => field.name === "collectionSlugs" && field.facet,
    ),
  );
  const hasCollectionFacet = schemaHasCollectionSlugs
    ? await typesenseSupportsFacet("collectionSlugs")
    : false;

  // Get all topic fields from schema
  const allTopicFields = manifestSchema.fields
    .map((field: any) => {
      if (!field.name.startsWith("topic_")) return false;
      return field.name;
    })
    .filter((t: any) => t) as string[];

  // Apply facet config filtering and ordering
  const facets = allTopicFields
    .map((field) => field.replace("topic_", "")) // Remove topic_ prefix for config matching
    .filter((facet) => !facetConfig.exclude.includes(facet)); // Apply exclusions

  // Apply ordering based on facetConfig.order
  const orderedFacets: string[] = [];
  const unorderedFacets: string[] = [];

  // First, add facets in the specified order
  for (const orderedFacet of facetConfig.order) {
    if (facets.includes(orderedFacet)) {
      orderedFacets.push(`topic_${orderedFacet}`);
    }
  }

  // Then, add remaining facets that weren't in the order config
  for (const facet of facets) {
    if (!facetConfig.order.includes(facet)) {
      unorderedFacets.push(`topic_${facet}`);
    }
  }

  const finalFacets = [...orderedFacets, ...unorderedFacets];

  searchConfiguration.additionalSearchParameters = {
    query_by: `label,summary,type,plaintext,collections,${finalFacets.join(",")}`,
    highlight_fields: "label,summary",
    highlight_start_tag: "<mark>",
    highlight_end_tag: "</mark>",
    sort_by: "_rand():asc",
    per_page: 20,
  };

  const client = new TypesenseInstantSearchAdapter(searchConfiguration);

  return {
    facets: finalFacets,
    hasCollectionFacet,
    facetConfig,
    client,
    index: TYPESENSE_COLLECTION_NAME,
  };
}

// Helper function to toggle random sorting at runtime:
export function updateSearchAdapter(
  query: string,
  adapter: TypesenseInstantSearchAdapter,
) {
  const params = searchConfiguration.additionalSearchParameters;
  const enable = query.trim().length === 0;
  if (params) {
    params.sort_by = enable ? "_rand():asc" : "";
  }
  adapter.updateConfiguration(searchConfiguration);
}
