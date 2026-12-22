"use client";

import { Link } from "@/i18n/navigation";
import { searchUrl } from "@/searchUrl";
import type { Collection } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import {
  type CSSProperties,
  type Ref,
  Suspense,
  lazy,
  useCallback,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FocusScope, useModalOverlay } from "react-aria";
import { flushSync } from "react-dom";
import { SearchIcon, SearchInput, SearchLoading, SearchUnavailable, searchButton } from "./SearchControls";
import type { SearchScopeValue } from "./SearchProvider";

export type PortableSearchHandle = { open: (opener?: HTMLElement | null) => void };

// Every page renders the dialog; only opening it loads the search client.
const PortablePanel = lazy(() => import("./PortablePanel").catch(() => ({ default: SearchUnavailable })));

const isMobile = () => window.matchMedia("(max-width: 767px)").matches;
// Space kept between the search and the site header (or the edges of the window), in pixels.
const gap = 16;

/**
 * The part of the page above an on-screen keyboard. A keyboard shrinks and pans the visual viewport while the layout
 * viewport (and 100dvh) stays put, so the search is sized and placed against this instead.
 */
function useVisibleArea(active: boolean) {
  const [area, setArea] = useState<{ top: number; height: number }>();
  useLayoutEffect(() => {
    const visible = window.visualViewport;
    if (!active || !visible) return;
    const measure = () => {
      // Leave pinch zoom to the browser.
      if (visible.scale !== 1) return setArea(undefined);
      const { offsetTop: top, height } = visible;
      setArea((old) => (old?.top === top && old.height === height ? old : { top, height }));
    };
    measure();
    visible.addEventListener("resize", measure);
    visible.addEventListener("scroll", measure);
    return () => {
      visible.removeEventListener("resize", measure);
      visible.removeEventListener("scroll", measure);
    };
  }, [active]);
  return area;
}

/**
 * The search opened from the header, a page's own search action or Cmd-K, with everything it needs at the top: the
 * field, filters, the way to the full page and close. Results sit below with the filters beside them, or over their
 * lower part on phones, where the search fills the area above the keyboard from the first tap.
 */
export function PortableSearch({
  ref,
  collections,
  scope,
}: {
  ref: Ref<PortableSearchHandle>;
  collections: Collection | null;
  scope?: SearchScopeValue;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [activated, setActivated] = useState(false);
  const [offset, setOffset] = useState(gap);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState<string>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fullHref, setFullHref] = useState<string>();
  const [selection, setSelection] = useState<HTMLElement | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const filtersTrigger = useRef<HTMLButtonElement>(null);
  const filtersClose = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement>(null);
  const filtersId = useId();
  const area = useVisibleArea(open);

  useLayoutEffect(() => {
    if (!open) return;
    function updateOffset() {
      // Short windows, including phones rotated during search, need the header space for results.
      const header = document.querySelector("[data-site-header]")?.getBoundingClientRect().bottom ?? 0;
      setOffset(window.innerHeight < 560 ? 8 : Math.max(0, header) + gap);
    }
    updateOffset();
    window.addEventListener("resize", updateOffset);
    return () => window.removeEventListener("resize", updateOffset);
  }, [open]);

  function show(from?: HTMLElement | null) {
    if (!open) {
      opener.current = from ?? (document.activeElement as HTMLElement | null);
      // iOS only raises the keyboard for a field focused during the tap itself, so it has to be on screen by then.
      flushSync(() => {
        setActivated(true);
        setOpen(true);
      });
    }
    setSubmittedQuery(undefined);
    if (isMobile()) setFiltersOpen(false);
    input.current?.focus({ preventScroll: true });
    input.current?.select();
  }

  useImperativeHandle(ref, () => ({ open: show }));

  function close() {
    setSubmittedQuery(undefined);
    setOpen(false);
    // The page is inert until the dialog has closed.
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    });
  }

  const { modalProps } = useModalOverlay(
    { isDismissable: true, shouldCloseOnInteractOutside: () => !isMobile() },
    {
      isOpen: open,
      point: null,
      setPoint() {},
      close,
      open: () => show(),
      toggle: () => (open ? close() : show()),
      setOpen: (next) => (next ? show() : close()),
    },
    root,
  );

  function openFilters() {
    setFiltersOpen(true);
    // The filters are not rendered until search has loaded.
    requestAnimationFrame(() => filtersClose.current?.focus({ preventScroll: true }));
  }

  const focusFilters = useCallback(() => filtersTrigger.current?.focus({ preventScroll: true }), []);

  const closeFilters = useCallback(() => {
    setFiltersOpen(false);
    requestAnimationFrame(focusFilters);
  }, [focusFilters]);

  return (
    <>
      {/* Blurs the page on larger screens. On phones it hides the page, also while the keyboard slides in or out. */}
      <div
        aria-hidden="true"
        data-search-backdrop=""
        className={`fixed inset-0 z-[59] bg-gray-200 transition-[opacity,visibility] duration-200 ease-out motion-reduce:transition-none md:bg-black/30 md:backdrop-blur-[3px] ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      />
      <FocusScope contain={open}>
        {/* Open and close motion lives in globals.css under [data-search-panel]. */}
        <div
          {...modalProps}
          ref={root}
          // biome-ignore lint/a11y/useSemanticElements: react-aria provides the modal behaviour, including iOS scroll locking.
          role="dialog"
          aria-modal="true"
          aria-label={t("Search")}
          // Takes focus when the keyboard is dismissed, so that the field does not immediately raise it again.
          tabIndex={-1}
          inert={!open}
          data-search-panel=""
          data-open={open || undefined}
          onKeyDown={(event) => {
            if (!event.nativeEvent.isComposing) modalProps.onKeyDown?.(event);
          }}
          onClick={(event) => {
            const link = (event.target as Element).closest<HTMLAnchorElement>("article a");
            // A link to the page underneath does not navigate, which would leave the search open.
            if (
              link?.pathname === window.location.pathname &&
              !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
            )
              close();
          }}
          style={
            {
              "--search-top": `${area?.top ?? 0}px`,
              "--search-visible": area ? `${area.height}px` : "100dvh",
              "--search-offset": `${offset}px`,
            } as CSSProperties
          }
          className="fixed inset-x-0 top-[var(--search-top)] z-[60] hidden h-[var(--search-visible)] flex-col overflow-clip bg-gray-200 text-black outline-none data-[open]:flex md:inset-x-5 md:top-[calc(var(--search-top)+var(--search-offset))] md:h-[min(48rem,calc(var(--search-visible)-var(--search-offset)-1rem))] md:border md:border-black/30 md:shadow-xl lg:inset-x-[max(2.5rem,calc(50%_-_37.5rem))]"
        >
          {/* Clipped rather than hidden: focusing a filter in the rising sheet would scroll a hidden overflow, and the field with it. */}
          {/* Phones: field and close, then filters, active filters and the full page. Larger screens: one row, with
              any active filters below it. */}
          <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] border-b border-black/20 bg-white md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
            <SearchInput
              inputRef={input}
              className="col-span-2 row-start-1 min-h-12 md:col-span-1"
              value={query}
              onChange={(next) => {
                setQuery(next);
                if (isMobile()) setFiltersOpen(false);
              }}
              onCancelFocus={() => setSubmittedQuery(undefined)}
              onSearch={() => {
                const submitted = query.trim();
                setQuery(submitted);
                setSubmittedQuery(submitted);
                if (isMobile()) setFiltersOpen(false);
              }}
            />
            <button
              ref={filtersTrigger}
              type="button"
              className={`${searchButton} col-start-1 row-start-2 border-t border-black/20 px-3 md:col-start-2 md:row-start-1 md:border-s md:border-t-0 md:px-4 ${filtersOpen ? "bg-gray-200" : ""}`}
              onClick={() => (filtersOpen ? closeFilters() : openFilters())}
              aria-expanded={filtersOpen}
              aria-controls={filtersId}
            >
              <SearchIcon name="filters" className="size-5" />
              {t("Search filters")}
            </button>
            <Link
              className={`${searchButton} col-start-3 row-start-2 border-t border-black/20 md:row-start-1 md:border-s md:border-t-0 lg:px-4`}
              href={
                fullHref ??
                searchUrl({
                  query,
                  scope: scope?.collection,
                  refinementList: scope?.pageType ? { pageType: [scope.pageType] } : undefined,
                })
              }
              title={t("Open full search")}
              prefetch={false}
            >
              <SearchIcon name="external" className="size-5" />
              <span className="sr-only lg:not-sr-only">{t("Open full search")}</span>
            </Link>
            <button
              type="button"
              className={`${searchButton} col-start-3 row-start-1 border-s border-black/20 md:col-start-4 md:min-w-12`}
              onClick={close}
              aria-label={t("Close")}
            >
              <SearchIcon name="close" />
            </button>
            <div
              ref={setSelection}
              className="col-start-2 row-start-2 flex min-w-0 items-center overflow-x-auto border-t border-black/20 px-1 md:col-span-full md:col-start-1 md:max-h-28 md:items-start md:px-3 md:py-2 md:empty:hidden max-md:[&>ul]:w-max max-md:[&>ul]:flex-nowrap max-md:[&_button]:max-w-[min(13rem,calc(100vw_-_9.5rem))] max-md:[&_button]:whitespace-nowrap max-md:[&_span]:truncate"
            />
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col">
            {activated && selection && (
              <Suspense fallback={<SearchLoading />}>
                <PortablePanel
                  query={query}
                  submittedQuery={submittedQuery}
                  collections={collections}
                  scope={scope}
                  selection={selection}
                  filters={{ id: filtersId, open: filtersOpen, onClose: closeFilters, closeRef: filtersClose }}
                  onBeforeRemove={focusFilters}
                  onScroll={() => {
                    // Scrolling the results by touch puts the keyboard away, as native lists do.
                    if (document.activeElement === input.current) root.current?.focus({ preventScroll: true });
                  }}
                  onHref={setFullHref}
                />
              </Suspense>
            )}
          </div>
        </div>
      </FocusScope>
    </>
  );
}
