"use client";

import { Link } from "@/i18n/navigation";
import type { SearchFields } from "@/search";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import {
  type CSSProperties,
  type Ref,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { FocusScope, useModalOverlay } from "react-aria";
import { useInstantSearch, useSearchBox } from "react-instantsearch";
import { useCollectionTree } from "./CollectionFacet";
import { FilterSheet } from "./FilterSheet";
import { SearchIcon, SearchInput, searchButton } from "./SearchControls";
import { SearchFilters } from "./SearchFilters";
import { SearchResults } from "./SearchResults";
import { SearchSelection } from "./SearchSelection";
import { useSearchShortcut } from "./SearchShortcut";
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
// Space kept between the open panel and the site header (or the top of the window once it has scrolled away).
const headerGap = 16;

function subscribeToMobile(change: () => void) {
  const media = window.matchMedia(mobileQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

// Safe-area insets protect the home indicator. The keyboard can instead shrink
// and pan the visual viewport while the layout viewport (and 100dvh) stays put.
// Measure from expansion, before the first character opens the results panel.
function useMobileViewport(active: boolean) {
  const [viewport, setViewport] = useState<{ top: number; height: number }>();
  useLayoutEffect(() => {
    const visible = window.visualViewport;
    if (!active || !visible) return;
    const measure = () => {
      // Leave pinch zoom to the browser. A full-height viewport needs no adjustment.
      setViewport(
        visible.scale === 1 && visible.height < window.innerHeight - 1
          ? { top: visible.offsetTop, height: visible.height }
          : undefined,
      );
    };
    measure();
    visible.addEventListener("resize", measure);
    visible.addEventListener("scroll", measure);
    return () => {
      visible.removeEventListener("resize", measure);
      visible.removeEventListener("scroll", measure);
      setViewport(undefined);
    };
  }, [active]);
  return active ? viewport : undefined;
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
  const filtersClose = useRef<HTMLButtonElement>(null);
  const lastTrigger = useRef<View>("results");
  const panelId = useId();
  const tree = useCollectionTree(featured, collection, slug);
  const scope = slug ?? collection?.["hss:slug"];

  const panelOpen = view !== null;
  const mobilePanel = isMobile && panelOpen;
  const compact = !expanded && !view && !query;
  const collapsedOnDesktop = pastAnchor && compact;
  const viewport = useMobileViewport(isMobile && !compact);
  const mobileDock = mobilePanel || Boolean(viewport);

  // The panel opens as a short loading strip and grows to full height once its first results arrive.
  const [revealed, setRevealed] = useState(false);
  if (revealed && !panelOpen) setRevealed(false);
  const reveal = useCallback(() => setRevealed(true), []);

  // Moving between the hero and the floating dock swaps the bar's container: resize it at once there, and only
  // animate the width when the bar itself expands or compacts.
  const [widthAnchor, setWidthAnchor] = useState(pastAnchor);
  const [instantWidth, setInstantWidth] = useState(false);
  if (widthAnchor !== pastAnchor) {
    setWidthAnchor(pastAnchor);
    setInstantWidth(true);
  }
  useEffect(() => {
    if (!instantWidth) return;
    // Two frames, so the new width is painted before the transition is restored.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setInstantWidth(false));
    });
    return () => cancelAnimationFrame(frame);
  }, [instantWidth]);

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
        const header = document.querySelector("[data-site-header]")?.getBoundingClientRect().bottom ?? 0;
        const above = rect.top - Math.max(0, header) - headerGap;
        const below = window.innerHeight - rect.bottom - 12;
        const placeBelow = !pastAnchor && above < 280 && below > above;
        // The height variable sizes the content inside the two 1px panel borders.
        const height = Math.max(0, Math.floor(placeBelow ? below : above) - 2);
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

  useSearchShortcut(() => {
    setSubmittedQuery(undefined);
    if ((!view && query.trim()) || (isMobile && view === "filters")) open("results");
    expand();
    requestAnimationFrame(() => input.current?.select());
  });

  function toggleFilters() {
    if (view === "filters") return closeFilters();
    open("filters");
    // The sheet is not rendered until search has loaded; the panel's close button is always there.
    requestAnimationFrame(() =>
      (filtersClose.current?.getClientRects().length ? filtersClose.current : closeButton.current)?.focus({
        preventScroll: true,
      }),
    );
  }

  function closeFilters() {
    setView("results");
    requestAnimationFrame(() => filtersTrigger.current?.focus({ preventScroll: true }));
  }

  const floating = pastAnchor && !mobilePanel;

  return (
    <div data-portable-search="" ref={anchor} className={docked ? undefined : "min-h-12 w-full"}>
      {!isMobile && (
        // Stays mounted so it can fade out with the panel as well as in.
        <div
          aria-hidden="true"
          data-search-backdrop=""
          className={`fixed inset-0 ${floating ? "z-[39]" : "z-[29]"} bg-black/30 backdrop-blur-[3px] transition-[opacity,visibility] duration-200 ease-out motion-reduce:transition-none ${panelOpen ? "visible opacity-100" : "invisible opacity-0"}`}
        />
      )}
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
          style={viewport}
          className={
            mobileDock
              ? `fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col justify-end ${mobilePanel ? "bg-gray-200" : "pointer-events-none"}`
              : pastAnchor
                ? // The floating search spans the same content width as the hero search; compact, only the bar
                  // inside takes pointer events, so the page beside it stays clickable while its width animates.
                  `fixed ${process.env.NODE_ENV === "development" ? "bottom-20" : "bottom-[max(1rem,env(safe-area-inset-bottom))]"} left-5 lg:left-[max(2.5rem,calc(50%_-_37.5rem))] right-5 lg:right-[max(2.5rem,calc(50%_-_37.5rem))] z-40 ${compact ? "pointer-events-none" : ""}`
                : "relative z-30 w-full"
          }
        >
          {/* Open, reveal and close motion lives in globals.css under [data-search-panel]. */}
          <div
            id={panelId}
            data-search-panel=""
            data-open={panelOpen || undefined}
            data-below={(!isMobile && position.below) || undefined}
            data-revealed={revealed || undefined}
            inert={!panelOpen}
            className={`relative min-h-0 flex-col overflow-hidden [&>output]:pr-14 [&>p]:pr-14 bg-gray-200 text-black md:absolute md:inset-x-0 md:h-[var(--portable-panel-height)] md:border md:border-black/30 md:shadow-xl ${position.below ? "md:top-full" : "md:bottom-full"} ${mobilePanel ? "flex flex-1" : view ? "flex" : "hidden"}`}
            style={
              {
                "--portable-search-height": `${position.height}px`,
                // The height variable sizes the content; the panel's height includes its two 1px borders.
                "--portable-panel-height": `calc(min(${revealed ? "48rem" : "6rem"}, var(--portable-search-height)) + 2px)`,
              } as CSSProperties
            }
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
                    filtersClose={filtersClose}
                    closeFilters={closeFilters}
                    onSettled={reveal}
                  />
                )}
              </SearchWrapper>
            )}
          </div>
          <div
            ref={bar}
            // Compact, the bar is exactly its two buttons wide (2 × 2.75rem plus three 1px borders). Its width
            // transitions between that and the full width; compacting waits a moment for the panel to fold away.
            className={`pointer-events-auto relative flex min-h-12 items-stretch overflow-hidden bg-white text-black ${panelOpen ? "" : "shadow-sm"} ${mobileDock ? "shrink-0 border-t border-black/30 pb-[env(safe-area-inset-bottom)]" : "border border-black/30"} ${instantWidth ? "" : "transition-[width] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"} ${compact ? `w-[calc(5.5rem+3px)] delay-100 ${collapsedOnDesktop ? "" : "md:w-full"}` : "w-full"}`}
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
  filtersClose,
  closeFilters,
  onSettled,
}: {
  query: string;
  submittedQuery?: string;
  fields: SearchFields;
  topics: string[];
  tree: ReturnType<typeof useCollectionTree>;
  view: View | null;
  filtersClose: Ref<HTMLButtonElement>;
  closeFilters: () => void;
  onSettled: () => void;
}) {
  const t = useTranslations();
  const { query: searchQuery, refine } = useSearchBox();
  const { indexUiState, results: searchResults, status } = useInstantSearch();
  const results = useRef<HTMLElement>(null);
  const filtersOpen = view === "filters";
  const settled = view !== null && status === "idle" && Boolean(searchResults) && !searchResults.__isArtificial;

  useEffect(() => {
    if (settled) onSettled();
  }, [settled, onSettled]);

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
    // The panel sets the height and keeps it whether or not the filters are open, so toggling them never jumps.
    <div className="flex min-h-0 flex-1 flex-col">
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
      {/* Results on the left, filters on the right on larger screens: the filter column's width animates. */}
      <div className="relative flex min-h-0 flex-1 flex-col [--filters-width:18rem] md:flex-row lg:[--filters-width:22rem]">
        <section
          ref={results}
          aria-label={t("Search results")}
          className="min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain"
        >
          <SearchResults tree={tree} compact submittedQuery={submittedQuery} />
        </section>
        <FilterSheet open={filtersOpen} onClose={closeFilters} closeRef={filtersClose}>
          <SearchFilters fields={fields} topics={topics} tree={tree} />
        </FilterSheet>
      </div>
    </div>
  );
}
