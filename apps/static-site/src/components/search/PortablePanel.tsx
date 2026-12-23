"use client";

import type { SearchFields } from "@/search";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import { type Ref, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useInstantSearch, useSearchBox } from "react-instantsearch";
import { useMediaQuery } from "usehooks-ts";
import { useCollectionTree } from "./CollectionFacet";
import { FilterSheet } from "./FilterSheet";
import { SearchFilters } from "./SearchFilters";
import type { SearchScopeValue } from "./SearchProvider";
import { SearchResults } from "./SearchResults";
import { SearchSelection } from "./SearchSelection";
import { SearchWrapper } from "./SearchWrapper";
import { fullSearchHref, scopeFilter } from "./searchState";

type PortablePanelProps = {
  query: string;
  submittedQuery?: string;
  collections: Collection | null;
  scope?: SearchScopeValue;
  /** Where the active filters are shown, in the toolbar above the results. */
  selection: HTMLElement;
  filters: { id: string; open: boolean; onClose: () => void; closeRef: Ref<HTMLButtonElement> };
  /** Called before an active filter disappears together with the button that has focus. */
  onBeforeRemove: () => void;
  onScroll: () => void;
  onHref: (href: string) => void;
};

/** Results and filters of the portable search, loaded when it is first opened. */
export default function PortablePanel(props: PortablePanelProps) {
  const { collections, scope, query } = props;
  const tree = useCollectionTree(collections);
  return (
    <SearchWrapper
      randomizeEmpty={false}
      initialState={(fields) => ({
        query,
        configure: { filters: scopeFilter(fields, scope?.collection, tree.bySlug) },
        refinementList: scope?.pageType ? { [fields.pageType]: [scope.pageType] } : undefined,
      })}
    >
      {(topics, { fields }) => <Panel {...props} fields={fields} topics={topics} tree={tree} />}
    </SearchWrapper>
  );
}

function Panel({
  query,
  submittedQuery,
  fields,
  topics,
  tree,
  selection,
  filters,
  onBeforeRemove,
  onScroll,
  onHref,
}: PortablePanelProps & {
  fields: SearchFields;
  topics: string[];
  tree: ReturnType<typeof useCollectionTree>;
}) {
  const t = useTranslations();
  const { query: searchQuery, refine } = useSearchBox();
  const { indexUiState } = useInstantSearch();
  const mobile = useMediaQuery("(max-width: 767px)");
  const results = useRef<HTMLElement>(null);
  const href = fullSearchHref(indexUiState, fields, query);

  useEffect(() => onHref(href), [href, onHref]);

  useEffect(() => {
    if (searchQuery === query) return;
    const timer = setTimeout(() => refine(query), 150);
    return () => clearTimeout(timer);
  }, [query, searchQuery, refine]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: new pages and queries restart the result list.
  useEffect(() => {
    results.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [indexUiState.page, indexUiState.query]);

  return (
    // Results on the left, filters on the right on larger screens: the filter column's width animates.
    <div className="relative flex min-h-0 flex-1 flex-col [--filters-width:18rem] md:flex-row lg:[--filters-width:22rem]">
      {createPortal(<SearchSelection fields={fields} tree={tree} onBeforeRemove={onBeforeRemove} />, selection)}
      <section
        ref={results}
        inert={mobile && filters.open}
        aria-label={t("Search results")}
        className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain"
        onTouchMove={onScroll}
      >
        <SearchResults tree={tree} compact submittedQuery={submittedQuery} />
      </section>
      <FilterSheet {...filters}>
        <SearchFilters fields={fields} topics={topics} tree={tree} />
      </FilterSheet>
    </div>
  );
}
