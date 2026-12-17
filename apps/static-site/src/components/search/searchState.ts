import { type SearchFields, TYPESENSE_COLLECTION_NAME } from "@/search";
import type { useConnector, useInstantSearch } from "react-instantsearch";
import type { CollectionNode } from "./CollectionFacet";
import { type CollectionGraph, normalizeSelection } from "./collectionSelection";

type IndexState = ReturnType<typeof useInstantSearch>["indexUiState"];
type UiState = ReturnType<typeof useInstantSearch>["uiState"];

type RouteSelection = {
  query?: string;
  scope?: string;
  refinementList?: Record<string, string[]>;
  range?: Record<string, string>;
  menu?: Record<string, string>;
  page?: number | string;
};

type RouteState = Record<string, RouteSelection>;

const slugPattern = /^(?:collections|publications|exhibitions)\/[\p{L}\p{N}_.~%-]+(?:\/[\p{L}\p{N}_.~%-]+)*$/u;

export function scopeFilter(fields: SearchFields, slug?: string, collections?: ReadonlyMap<string, CollectionNode>) {
  if (!slug || !slugPattern.test(slug)) return undefined;
  if (fields.collections === "collectionSlugs") return `collectionSlugs:=\`${slug}\``;

  // The original index records direct memberships and may omit ancestor slugs.
  const descendants = new Set([slug]);
  function addChildren(node?: CollectionNode) {
    for (const child of node?.children ?? []) {
      if (descendants.has(child.slug) || !slugPattern.test(child.slug)) continue;
      descendants.add(child.slug);
      addChildren(child);
    }
  }
  addChildren(collections?.get(slug));
  return `collections:=[${[...descendants].map((value) => `\`${value}\``).join(",")}]`;
}

export function scopeFromFilter(filter: unknown) {
  if (typeof filter !== "string") return undefined;
  const slug = /^(?:collections|collectionSlugs):=\[?`([^`]+)`/.exec(filter)?.[1];
  return slug && slugPattern.test(slug) ? slug : undefined;
}

type ScopeConnector = Parameters<typeof useConnector<Record<string, never>, { $$type: "ais.configure" }>>[0];

// Scope is a separate constraint so selected collection facets can still be combined with OR.
export const connectScope: ScopeConnector = () => () => ({
  $$type: "ais.configure",
  init() {},
  getWidgetSearchParameters: (state, { uiState }) => state.setQueryParameter("filters", uiState.configure?.filters),
  getWidgetUiState: (uiState, { searchParameters }) => ({
    ...uiState,
    configure: { ...uiState.configure, filters: searchParameters.filters },
  }),
  dispose: ({ state }) => state.setQueryParameter("filters", undefined),
});

function routeSelection(state: IndexState, fields: SearchFields): RouteSelection {
  const refinementList = { ...state.refinementList };
  // Keep public URLs independent of the field names of an older index.
  for (const [actual, canonical] of [
    [fields.pageType, "pageType"],
    [fields.collections, "collectionSlugs"],
    [fields.objectType, "objectType"],
  ] as const) {
    if (!actual || actual === canonical || !refinementList[actual]) continue;
    refinementList[canonical] = refinementList[actual];
    delete refinementList[actual];
  }
  return {
    query: state.query || undefined,
    scope: scopeFromFilter(state.configure?.filters),
    refinementList,
    range: state.range,
    page: state.page,
  };
}

export function searchRouting(
  fields: SearchFields,
  topicFields: string[],
  collections?: ReadonlyMap<string, CollectionNode>,
  graph?: CollectionGraph,
) {
  const index = TYPESENSE_COLLECTION_NAME;

  return {
    stateMapping: {
      stateToRoute(state: UiState): RouteState {
        return { [index]: routeSelection(state[index] ?? {}, fields) };
      },
      routeToState(state: unknown): UiState {
        const route = (state as RouteState | undefined)?.[index];
        if (!route) return {};
        const refinements = route.refinementList ?? {};
        const refinementList: NonNullable<IndexState["refinementList"]> = {};
        for (const [actual, canonical, legacy] of [
          [fields.pageType, "pageType", "type"],
          [fields.collections, "collectionSlugs", "collections"],
          [fields.objectType, "objectType", "topic_exampleOfWork"],
          ...topicFields.filter((field) => field !== fields.objectType).map((field) => [field, field, field] as const),
        ] as const) {
          if (!actual) continue;
          const values = refinements[canonical] ?? refinements[legacy];
          if (Array.isArray(values)) refinementList[actual] = values.filter((value) => typeof value === "string");
        }
        // Shared links may name only a parent collection; results, chips and filters use the complete set.
        const selectedCollections = refinementList[fields.collections];
        if (graph && selectedCollections?.length)
          refinementList[fields.collections] = normalizeSelection(graph, selectedCollections);

        if (!refinementList[fields.pageType] && typeof route.menu?.type === "string") {
          refinementList[fields.pageType] = [route.menu.type];
        }

        const pageTypes = refinementList[fields.pageType];
        if (pageTypes)
          refinementList[fields.pageType] = [
            ...new Set(
              pageTypes.map((value) => {
                if (fields.pageType === "pageType" && value === "Manifest") return "Object";
                if (fields.pageType === "type" && value === "Object") return "Manifest";
                return value;
              }),
            ),
          ];

        const year = route.range?.year;
        const page = Number(route.page);
        return {
          [index]: {
            query: typeof route.query === "string" ? route.query : undefined,
            configure: {
              filters: scopeFilter(fields, typeof route.scope === "string" ? route.scope : undefined, collections),
            },
            refinementList,
            range: fields.year && typeof year === "string" && /^-?\d*:-?\d*$/.test(year) ? { year } : undefined,
            page: Number.isSafeInteger(page) && page > 0 ? page : undefined,
          },
        };
      },
    },
  };
}

export function fullSearchHref(state: IndexState, fields: SearchFields, query: string) {
  const selection = routeSelection({ ...state, query }, fields);
  const index = TYPESENSE_COLLECTION_NAME;
  const params = new URLSearchParams();

  if (selection.query) params.set(`${index}[query]`, selection.query);
  if (selection.scope) params.set(`${index}[scope]`, selection.scope);
  for (const [field, values] of Object.entries(selection.refinementList ?? {})) {
    values.forEach((value, position) => params.set(`${index}[refinementList][${field}][${position}]`, value));
  }
  if (selection.range?.year) params.set(`${index}[range][year]`, selection.range.year);

  if (selection.page && Number(selection.page) > 1) params.set(`${index}[page]`, String(selection.page));

  const queryString = params.toString();
  return queryString ? `/search?${queryString}` : "/search";
}
