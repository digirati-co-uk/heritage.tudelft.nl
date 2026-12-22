"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Pagination, useHits, useInstantSearch } from "react-instantsearch";
import type { useCollectionTree } from "./CollectionFacet";
import { SearchHit, type SearchRecord } from "./SearchHit";

export function SearchResults({
  tree,
  compact = false,
  submittedQuery,
}: {
  tree: ReturnType<typeof useCollectionTree>;
  compact?: boolean;
  submittedQuery?: string;
}) {
  const t = useTranslations();
  const { items, results } = useHits<SearchRecord>();
  const { status } = useInstantSearch();
  const loading = !results || results.__isArtificial || status === "loading" || status === "stalled";
  // Quick responses keep the previous summary rather than flashing "Searching"; the indicator follows after 200ms.
  const searching = !results || results.__isArtificial || status === "stalled";

  const firstHit = useRef<HTMLAnchorElement>(null);
  const message = useRef<HTMLOutputElement>(null);
  const error = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    // Live results may still belong to the previous, debounced query.
    if (submittedQuery === undefined) return;
    if (status === "error") {
      error.current?.focus();
    } else if (!loading && results?.query === submittedQuery) {
      (firstHit.current ?? message.current)?.focus();
    }
  }, [submittedQuery, loading, results, status]);

  return (
    <>
      {loading && status !== "error" && <div aria-hidden="true" className="search-progress" />}
      <output
        ref={message}
        tabIndex={-1}
        className={`block px-3 py-2 focus:outline-2 focus:-outline-offset-2 ${compact ? "" : "sm:px-5"}`}
      >
        {status !== "error" &&
          (searching
            ? t("Searching collections")
            : items.length
              ? t("Search result count", { count: results?.nbHits ?? 0 })
              : t("No results found"))}
      </output>
      {status === "error" ? (
        <p ref={error} tabIndex={-1} className="px-3 py-4 text-red-800" role="alert">
          {t("Search unavailable")}
        </p>
      ) : (
        // Results being replaced dim only once a request is slow, and brighten as soon as it lands.
        <div
          aria-busy={loading}
          data-search-hits=""
          className="transition-opacity duration-200 ease-out aria-busy:opacity-70 aria-busy:delay-300 motion-reduce:transition-none"
        >
          <ul className="divide-y divide-black/15">
            {items.map((hit, index) => (
              <li key={hit.objectID}>
                <SearchHit
                  titleRef={index === 0 ? firstHit : undefined}
                  hit={hit}
                  collections={tree.bySlug}
                  compact={compact}
                />
              </li>
            ))}
          </ul>
          {(results?.nbPages ?? 0) > 1 && (
            <Pagination
              padding={1}
              showFirst={false}
              showLast={false}
              translations={{
                previousPageItemAriaLabel: t("Search previous page"),
                nextPageItemAriaLabel: t("Search next page"),
                pageItemAriaLabel: ({ currentPage }) => t("Search result page", { page: currentPage }),
              }}
              classNames={{
                root: "border-t border-black/15 p-3",
                list: "flex flex-wrap justify-center gap-1.5",
                link: "flex min-h-10 min-w-10 items-center justify-center px-2 hover:bg-gray-300 focus-visible:outline focus-visible:outline-2",
                selectedItem: "bg-[#1d1f71] text-white",
                disabledItem: "opacity-40",
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
