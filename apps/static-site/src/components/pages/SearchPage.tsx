"use client";

import type { SearchFields } from "@/search";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useInstantSearch, useSearchBox } from "react-instantsearch";
import { useCollectionTree } from "../search/CollectionFacet";
import { FilterSheet } from "../search/FilterSheet";
import { SearchIcon, SearchInput, searchButton } from "../search/SearchControls";
import { SearchFilters } from "../search/SearchFilters";
import { useFullSearchFocus } from "../search/SearchProvider";
import { SearchResults } from "../search/SearchResults";
import { SearchSelection } from "../search/SearchSelection";
import { SearchWrapper } from "../search/SearchWrapper";
import { fullSearchHref, searchRouting } from "../search/searchState";

export function SearchPage({ title, featured }: { title: string; featured: Collection | null }) {
  const tree = useCollectionTree(featured);
  const routing = useCallback(
    (fields: SearchFields, topics: string[]) => searchRouting(fields, topics, tree.bySlug, tree.graph),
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

  const input = useRef<HTMLInputElement>(null);
  const filtersId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersTrigger = useRef<HTMLButtonElement>(null);
  const filtersClose = useRef<HTMLButtonElement>(null);

  useFullSearchFocus(() => {
    setFiltersOpen(false);
    setSubmittedQuery(undefined);
    input.current?.focus();
    input.current?.select();
  });

  function openFilters() {
    setFiltersOpen(true);
    requestAnimationFrame(() => filtersClose.current?.focus({ preventScroll: true }));
  }

  function closeFilters() {
    setFiltersOpen(false);
    requestAnimationFrame(() => filtersTrigger.current?.focus({ preventScroll: true }));
  }

  return (
    <>
      <div className="flex border border-black/30 bg-white">
        <SearchInput
          inputRef={input}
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
          ref={filtersTrigger}
          type="button"
          className={`${searchButton} border-s border-black/20 md:hidden`}
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          onClick={() => (filtersOpen ? closeFilters() : openFilters())}
        >
          <SearchIcon name="filters" />
          <span className="sr-only">{t("Search filters")}</span>
        </button>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,3fr)_minmax(14rem,1fr)] md:gap-6">
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === "Escape" && filtersOpen && !event.nativeEvent.isComposing) {
              event.preventDefault();
              closeFilters();
            }
          }}
        >
          <FilterSheet id={filtersId} open={filtersOpen} onClose={closeFilters} closeRef={filtersClose} sidebar>
            <SearchFilters fields={fields} topics={topics} tree={tree} />
          </FilterSheet>
        </div>
        <section aria-label={t("Search results")} className="min-w-0 border border-black/15 bg-gray-100">
          <div className="flex items-start gap-2 border-b border-black/15 bg-white px-3 py-2">
            <div className="min-w-0 flex-1 self-center">
              <SearchSelection fields={fields} tree={tree} />
            </div>
            <CopySearchLink fields={fields} />
          </div>
          <SearchResults tree={tree} submittedQuery={submittedQuery} />
        </section>
      </div>
    </>
  );
}

function CopySearchLink({ fields }: { fields: SearchFields }) {
  const { indexUiState } = useInstantSearch();
  const t = useTranslations();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    clearTimeout(timer.current);
    try {
      // InstantSearch debounces history updates. A click can precede the address bar update.
      const url = new URL(window.location.href);
      const href = fullSearchHref(indexUiState, fields, indexUiState.query ?? "");
      url.search = new URL(href, url).search;
      await navigator.clipboard.writeText(url.href);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    timer.current = setTimeout(() => setStatus("idle"), 2500);
  }

  return (
    <div className="ms-auto flex shrink-0 items-center gap-2">
      <output aria-live="polite" className="text-sm empty:hidden">
        {status === "copied" ? t("Search link copied") : status === "failed" ? t("Search copy failed") : ""}
      </output>
      <button
        type="button"
        onClick={copy}
        title={t("Search copy link")}
        className={`${searchButton} min-h-10 min-w-10 border border-black/20 p-2 text-sm font-medium`}
      >
        <SearchIcon name={status === "copied" ? "check" : "link"} className="size-5" />
        <span className="sr-only sm:not-sr-only">{t("Search copy link")}</span>
      </button>
    </div>
  );
}
