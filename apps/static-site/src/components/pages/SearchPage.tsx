"use client";

import type { SearchFields } from "@/search";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useState } from "react";
import { useInstantSearch, useSearchBox } from "react-instantsearch";
import { useCollectionTree } from "../search/CollectionFacet";
import { SearchIcon, SearchInput, searchButton } from "../search/SearchControls";
import { SearchFilters } from "../search/SearchFilters";
import { SearchResults } from "../search/SearchResults";
import { SearchSelection } from "../search/SearchSelection";
import { SearchWrapper } from "../search/SearchWrapper";
import { searchRouting } from "../search/searchState";

export function SearchPage({ title, featured }: { title: string; featured: Collection | null }) {
  const tree = useCollectionTree(featured);
  const routing = useCallback(
    (fields: SearchFields, topics: string[]) => searchRouting(fields, topics, tree.bySlug),
    [tree],
  );
  return (
    <>
      <h1 className="mb-5 text-3xl font-medium leading-tight text-gray-900 md:text-4xl">{title}</h1>
      <SearchWrapper routing={routing} randomizeEmpty={false}>
        {(topics, { fields }) => <FullSearch tree={tree} topics={topics} fields={fields} />}
      </SearchWrapper>
    </>
  );
}

function FullSearch({
  tree,
  topics,
  fields,
}: {
  tree: ReturnType<typeof useCollectionTree>;
  topics: string[];
  fields: SearchFields;
}) {
  const t = useTranslations();
  const { refine } = useSearchBox();
  const { indexUiState } = useInstantSearch();
  const query = indexUiState.query ?? "";
  const [submittedQuery, setSubmittedQuery] = useState<string>();
  const [draft, setDraft] = useState(query);
  useEffect(() => setDraft(query), [query]);

  function changeQuery(next: string) {
    setDraft(next);
    refine(next);
  }

  const filtersId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  return (
    <>
      <div className="flex border border-black/30 bg-white">
        <SearchInput
          value={draft}
          onChange={changeQuery}
          onCancelFocus={() => setSubmittedQuery(undefined)}
          onSearch={() => {
            const submitted = draft.trim();
            changeQuery(submitted);
            setSubmittedQuery(submitted);
          }}
        />
        <button
          type="button"
          className={`${searchButton} border-s border-black/20 md:hidden`}
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          onClick={() => setFiltersOpen(!filtersOpen)}
        >
          <SearchIcon name="filters" />
          <span className="sr-only">{t("Search filters")}</span>
        </button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(14rem,1fr)] md:gap-6">
        <aside
          id={filtersId}
          aria-label={t("Search filters")}
          className={`self-start bg-gray-100 md:order-2 ${filtersOpen ? "" : "hidden md:block"}`}
        >
          <SearchFilters fields={fields} topics={topics} tree={tree} />
        </aside>
        <section aria-label={t("Search results")} className="min-w-0 border border-black/15 bg-gray-100">
          <div className="border-b border-black/15 bg-white px-3 py-2 empty:hidden">
            <SearchSelection fields={fields} tree={tree} />
          </div>
          <SearchResults tree={tree} submittedQuery={submittedQuery} />
        </section>
      </div>
    </>
  );
}
