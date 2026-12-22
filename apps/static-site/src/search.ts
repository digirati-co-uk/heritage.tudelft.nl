import { facetConfig } from "@/facets";
import TypesenseInstantSearchAdapter from "typesense-instantsearch-adapter";
import { IIIF_URL } from "./iiif.client";
import { TYPESENSE_COLLECTION_NAME } from "./searchUrl";

const TYPESENSE_API_KEY = process.env.NEXT_PUBLIC_TYPESENSE_API_KEY || "8EOitKCMTbxUKPZNqUEoQS9M2RGvpkZS";
const TYPESENSE_HOST = process.env.NEXT_PUBLIC_TYPESENSE_HOST || "63flhve71t2un5xgp.a1.typesense.net";
const TYPESENSE_PORT = process.env.NEXT_PUBLIC_TYPESENSE_PORT
  ? Number.parseInt(process.env.NEXT_PUBLIC_TYPESENSE_PORT)
  : 443;
const TYPESENSE_PROTOCOL = process.env.NEXT_PUBLIC_TYPESENSE_PROTOCOL || "https";

export { TYPESENSE_COLLECTION_NAME };

const typesenseNode = { host: TYPESENSE_HOST, port: TYPESENSE_PORT, protocol: TYPESENSE_PROTOCOL };
export const typesenseServerConfig = { apiKey: TYPESENSE_API_KEY, nodes: [typesenseNode] };

export type SearchFields = {
  pageType: "pageType" | "type";
  collections: "collectionSlugs" | "collections";
  objectType: "objectType" | "topic_exampleOfWork" | null;
  year: boolean;
};

type SchemaField = { name: string; facet?: boolean; index?: boolean };
type SearchSchema = { fields: SchemaField[] };
type SearchClient = TypesenseInstantSearchAdapter["searchClient"];
type SearchRequest = { indexName: string; params?: { query?: string } };

let schemaPromise: Promise<{ facets: string[]; fields: SearchFields }> | undefined;

async function supportsFacets(fields: string[]) {
  const { host, port, protocol } = typesenseNode;
  const url = new URL(
    `/collections/${encodeURIComponent(TYPESENSE_COLLECTION_NAME)}/documents/search`,
    `${protocol}://${host}:${port}`,
  );
  url.search = new URLSearchParams({ q: "*", facet_by: fields.join(","), per_page: "0" }).toString();

  const response = await fetch(url, { headers: { "X-TYPESENSE-API-KEY": TYPESENSE_API_KEY } });
  return response.ok;
}

async function loadSearchFields() {
  const response = await fetch(`${IIIF_URL}meta/search/manifests.schema.json`);
  if (!response.ok) throw new Error(`Failed to load search schema (${response.status})`);
  const schema: SearchSchema = await response.json();

  const topics = schema.fields
    .filter(({ name, facet, index }) => name.startsWith("topic_") && facet && index !== false)
    .map(({ name }) => name.slice("topic_".length))
    .filter((name) => !facetConfig.exclude.includes(name));
  const orderedTopics = [
    ...facetConfig.order.filter((name) => topics.includes(name)),
    ...topics.filter((name) => !facetConfig.order.includes(name)),
  ].map((name) => `topic_${name}`);

  // Generated IIIF data and the live Typesense index may be deployed independently.
  const candidates = [...facetConfig.fields, ...orderedTopics];
  const supported = new Set(
    (await supportsFacets(candidates))
      ? candidates
      : (await Promise.all(candidates.map(async (name) => ((await supportsFacets([name])) ? name : null)))).filter(
          (name) => name !== null,
        ),
  );
  const facets = orderedTopics.filter((name) => supported.has(name));
  const fields: SearchFields = {
    pageType: supported.has("pageType") ? "pageType" : "type",
    collections: supported.has("collectionSlugs") ? "collectionSlugs" : "collections",
    objectType: supported.has("objectType")
      ? "objectType"
      : facets.includes("topic_exampleOfWork")
        ? "topic_exampleOfWork"
        : null,
    year: supported.has("year"),
  };

  return { facets, fields };
}

export async function createTypesense({ randomizeEmpty = true } = {}) {
  schemaPromise ??= loadSearchFields().catch((error) => {
    schemaPromise = undefined;
    throw error;
  });
  const { facets, fields } = await schemaPromise;
  // The adapter ships CommonJS. Vite can expose its constructor one default export deeper than Next.
  const Adapter =
    "default" in TypesenseInstantSearchAdapter
      ? (TypesenseInstantSearchAdapter.default as typeof TypesenseInstantSearchAdapter)
      : TypesenseInstantSearchAdapter;
  const client = new Adapter({
    server: { ...typesenseServerConfig },
    additionalSearchParameters: {
      query_by: ["label", "summary", "type", "plaintext", "collections", ...facets].join(","),
      highlight_fields: "label,summary,plaintext",
      // Keep short descriptions and scientific formulae together around a match.
      highlight_affix_num_tokens: 16,
      highlight_start_tag: "<mark>",
      highlight_end_tag: "</mark>",
      per_page: 20,
    },
  });

  // The InstantSearch adapter doesn't expose the SDK's per-request abortSignal.
  // Keep cancellation local to this widget and leave facet autocomplete independent.
  let active: AbortController | undefined;
  let latest: Promise<unknown>;
  const multi = client.typesenseClient.multiSearch;
  const perform = multi.perform.bind(multi);
  multi.perform = (async (...[batch, params, options]: Parameters<typeof perform>) => {
    const signal = active?.signal;
    if (!signal || batch.searches.some((query) => query.facet_query)) return perform(batch, params, options);
    try {
      return await perform(batch, params, { ...options, abortSignal: signal });
    } catch (error) {
      if (!signal.aborted) throw error;
      // Skip response adaptation for cancelled batches. The caller follows the new search below.
      return { results: [] };
    }
  }) as typeof perform;
  // The adapter's default clearCache replaces the underlying client and drops the signal hook.
  client.clearCache = () => {
    client.typesenseClient.clearCache();
    return client.searchClient;
  };

  const search = client.searchClient.search.bind(client.searchClient) as (
    requests: SearchRequest[],
  ) => Promise<unknown>;
  const seed = Math.floor(Math.random() * 2147483646) + 1;
  client.searchClient.search = ((requests: SearchRequest[]) => {
    active?.abort();
    const controller = new AbortController();
    active = controller;
    // Keep a stable browse order per widget while preserving text relevance.
    const batch = randomizeEmpty
      ? requests.map((request) =>
          request.indexName === TYPESENSE_COLLECTION_NAME && !request.params?.query?.trim()
            ? { ...request, indexName: `${request.indexName}/sort/_rand(${seed}):asc` }
            : request,
        )
      : requests;
    // InstantSearch treats a rejection as a failed search. Resolve superseded calls
    // after the current one so its query ID wins without flashing empty results.
    latest = search(batch).then((result) => (controller.signal.aborted && active ? latest : result));
    return latest;
  }) as SearchClient["search"];

  return {
    facets,
    fields,
    cancel: () => {
      active?.abort();
      active = undefined;
    },
    hasCollectionFacet: fields.collections === "collectionSlugs",
    facetConfig,
    client,
    index: TYPESENSE_COLLECTION_NAME,
  };
}
