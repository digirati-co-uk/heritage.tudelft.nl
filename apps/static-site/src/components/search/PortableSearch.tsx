"use client";

import { Link } from "@/i18n/navigation";
import type { SearchFields } from "@/search";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { FocusScope, useModalOverlay } from "react-aria";
import { useInstantSearch, useSearchBox } from "react-instantsearch";
import { useCollectionTree } from "./CollectionFacet";
import { SearchIcon, SearchInput, searchButton } from "./SearchControls";
import { SearchFilters } from "./SearchFilters";
import { SearchResults } from "./SearchResults";
import { SearchSelection } from "./SearchSelection";
import { SearchWrapper } from "./SearchWrapper";
import { fullSearchHref, scopeFilter } from "./searchState";

type PortableSearchProps = {
  featured: Collection | null;
  collection?: Collection;
  slug?: string;
  docked?: boolean;
};

type View = "results" | "filters";
const mobileQuery = "(max-width: 767px)";

function subscribeToMobile(change: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

export function PortableSearch(props: PortableSearchProps) {
  return <PortableSearchBar key={props.slug ?? props.collection?.id} {...props} />;
}

function PortableSearchBar({ featured, collection, slug, docked = false }: PortableSearchProps) {
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState<string>();
  const [view, setView] = useState<View | null>(null);
  const [activated, setActivated] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pastAnchor = docked || scrolled;
  const [position, setPosition] = useState({ below: false, height: 480 });
  const isMobile = useSyncExternalStore(
    subscribeToMobile,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  const anchor = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const filtersTrigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const lastTrigger = useRef<View>("results");
  const panelId = useId();
  const tree = useCollectionTree(featured, collection, slug);
  const scope = slug ?? collection?.["hss:slug"];

  const panelOpen = view !== null;
  const mobilePanel = isMobile && panelOpen;
  const compact = !expanded && !view && !query;
  const collapsedOnDesktop = pastAnchor && compact;

  function close() {
    setSubmittedQuery(undefined);
    setView(null);
    setExpanded(false);
    requestAnimationFrame(() => {
      if (lastTrigger.current === "filters") filtersTrigger.current?.focus({ preventScroll: true });
      else
        (searchTrigger.current?.getClientRects().length ? searchTrigger.current : input.current)?.focus({
          preventScroll: true,
        });
    });
  }

  const { modalProps } = useModalOverlay(
    { isDismissable: !isMobile },
    {
      isOpen: panelOpen,
      point: null,
      setPoint() {},
      close,
      open: () => setView("results"),
      toggle: () => (view ? close() : setView("results")),
      setOpen: (open) => (open ? setView("results") : close()),
    },
    root,
  );

  useEffect(() => {
    const element = anchor.current;
    if (docked || !element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      const past = entry.boundingClientRect.bottom <= 0;
      setScrolled(past);
      if (past && !root.current?.contains(document.activeElement)) {
        setExpanded(false);
        setView(null);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [docked]);

  useEffect(() => {
    if (!panelOpen || isMobile) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = bar.current?.getBoundingClientRect();
        if (!rect) return;
        const above = rect.top;
        const below = window.innerHeight - rect.bottom;
        const placeBelow = !pastAnchor && above < 280 && below > above;
        const height = Math.max(0, Math.floor((placeBelow ? below : above) - 12));
        setPosition((old) => (old.below === placeBelow && old.height === height ? old : { below: placeBelow, height }));
      });
    };
    measure();
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [panelOpen, isMobile, pastAnchor]);

  function open(next: View) {
    if (!view) lastTrigger.current = next;
    setActivated(true);
    setView(next);
  }

  function changeQuery(next: string) {
    if (!next && !view) setExpanded(true);
    setQuery(next);
    if (next.trim() || view) open(isMobile ? "results" : (view ?? "results"));
  }

  function expand() {
    lastTrigger.current = "results";
    setExpanded(true);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }

  function toggleFilters() {
    open(view === "filters" ? "results" : "filters");
    if (!view) requestAnimationFrame(() => closeButton.current?.focus({ preventScroll: true }));
  }

  return (
    <div data-portable-search="" ref={anchor} className={docked ? undefined : "min-h-12 w-full"}>
      <FocusScope contain={panelOpen}>
        <div
          {...modalProps}
          ref={root}
          role={panelOpen ? "dialog" : undefined}
          aria-modal={panelOpen || undefined}
          aria-label={panelOpen ? t("Search in collections") : undefined}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (panelOpen) modalProps.onKeyDown?.(event);
            else if (event.key === "Escape" && expanded) {
              event.preventDefault();
              close();
            }
          }}
          className={
            mobilePanel
              ? "fixed inset-0 z-[60] flex h-dvh flex-col justify-end bg-gray-200"
              : pastAnchor
                ? `fixed ${process.env.NODE_ENV === "development" ? "bottom-20" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"} left-5 lg:left-[max(2.5rem,calc(50%_-_37.5rem))] z-40 max-w-[calc(100vw-2.5rem)] ${compact ? "" : "w-[min(56rem,calc(100vw-2rem))]"}`
                : "relative z-30 w-full"
          }
        >
          <div
            id={panelId}
            className={`relative min-h-0 flex-col overflow-hidden [&>output]:pr-14 [&>p]:pr-14 bg-gray-200 text-black md:absolute md:inset-x-0 md:border md:border-black/30 md:shadow-xl ${position.below ? "md:top-full" : "md:bottom-full"} ${mobilePanel ? "flex flex-1" : view ? "flex" : "hidden"}`}
            style={{ "--portable-search-height": `${position.height}px` } as CSSProperties}
          >
            <button
              ref={closeButton}
              type="button"
              className={`${searchButton} absolute top-1 right-1.5 z-10 bg-white`}
              onClick={close}
              aria-label={t("Close")}
            >
              <SearchIcon name="close" />
            </button>
            {activated && (
              <SearchWrapper
                randomizeEmpty={false}
                initialState={(fields) => ({ query, configure: { filters: scopeFilter(fields, scope, tree.bySlug) } })}
              >
                {(topics, { fields }) => (
                  <PortablePanel
                    query={query}
                    submittedQuery={submittedQuery}
                    fields={fields}
                    topics={topics}
                    tree={tree}
                    view={view}
                  />
                )}
              </SearchWrapper>
            )}
          </div>
          <div
            ref={bar}
            className={`relative flex min-h-12 items-stretch bg-white text-black ${panelOpen ? "" : "shadow-sm"} ${mobilePanel ? "shrink-0 border-t border-black/30 pb-[env(safe-area-inset-bottom)]" : "border border-black/30"} ${compact ? "w-fit md:w-full" : "w-full"}`}
          >
            {compact && (
              <button
                ref={searchTrigger}
                type="button"
                className={`${searchButton} ${collapsedOnDesktop ? "" : "md:hidden"}`}
                onClick={expand}
                aria-label={t("Expand search")}
              >
                <SearchIcon name="search" />
              </button>
            )}
            <SearchInput
              inputRef={input}
              className={collapsedOnDesktop ? "hidden" : compact ? "hidden md:flex" : ""}
              value={query}
              onChange={changeQuery}
              onInputClick={() => {
                if (query && !view) open("results");
              }}
              onCancelFocus={() => setSubmittedQuery(undefined)}
              onSearch={() => {
                const submitted = query.trim();
                setQuery(submitted);
                setSubmittedQuery(submitted);
                open(isMobile ? "results" : (view ?? "results"));
              }}
            />
            <button
              ref={filtersTrigger}
              type="button"
              className={`${searchButton} border-s border-black/20 ${view === "filters" ? "bg-gray-300" : "bg-gray-100"}`}
              onClick={toggleFilters}
              aria-controls={panelId}
              aria-expanded={view === "filters"}
              aria-label={t(view === "filters" && isMobile ? "Search results" : "Search filters")}
            >
              <SearchIcon name={view === "filters" && isMobile ? "results" : "filters"} />
            </button>
          </div>
        </div>
      </FocusScope>
    </div>
  );
}

function PortablePanel({
  query,
  submittedQuery,
  fields,
  topics,
  tree,
  view,
}: {
  query: string;
  submittedQuery?: string;
  fields: SearchFields;
  topics: string[];
  tree: ReturnType<typeof useCollectionTree>;
  view: View | null;
}) {
  const t = useTranslations();
  const { query: searchQuery, refine } = useSearchBox();
  const { indexUiState } = useInstantSearch();
  const results = useRef<HTMLElement>(null);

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
    <div className="flex min-h-0 flex-1 flex-col md:max-h-[min(38rem,var(--portable-search-height))]">
      <div className="flex shrink-0 items-start justify-end gap-1 border-b border-black/20 bg-white pl-1.5 pr-14 py-1">
        <div className="mr-auto max-h-28 min-w-0 overflow-auto p-0.5 empty:hidden">
          <SearchSelection fields={fields} tree={tree} />
        </div>
        <Link
          className={searchButton}
          href={fullSearchHref(indexUiState, fields, query)}
          aria-label={t("Open full search results")}
          title={t("Open full search results")}
          prefetch={false}
        >
          <SearchIcon name="external" className="size-5" />
        </Link>
      </div>
      <div
        className={`grid min-h-0 flex-1 ${view === "filters" ? "md:grid-cols-[minmax(0,2fr)_minmax(14rem,1fr)]" : ""}`}
      >
        <section
          ref={results}
          aria-label={t("Search results")}
          className={`min-w-0 overflow-auto overscroll-contain ${view === "filters" ? "hidden md:block" : ""}`}
        >
          <SearchResults tree={tree} compact submittedQuery={submittedQuery} />
        </section>
        <aside
          aria-label={t("Search filters")}
          className={`min-w-0 overflow-auto overscroll-contain md:border-s md:border-black/25 ${view === "filters" ? "" : "hidden"}`}
        >
          <SearchFilters fields={fields} topics={topics} tree={tree} />
        </aside>
      </div>
    </div>
  );
}
