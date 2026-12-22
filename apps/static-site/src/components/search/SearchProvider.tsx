"use client";

import { Link, usePathname } from "@/i18n/navigation";
import type { Collection } from "@iiif/presentation-3";
import {
  type ReactNode,
  type RefObject,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { PortableSearch, type PortableSearchHandle } from "./PortableSearch";

/** What a search opened from the current page starts within. Visitors can remove it like any other filter. */
export type SearchScopeValue = {
  /** Slug of an indexed collection, such as `collections/mgm`. */
  collection?: string;
  pageType?: "Publication" | "Exhibition";
};

type FullSearch = {
  focus?: () => void;
  pending: boolean;
};

type SearchContextValue = {
  /** Opens the portable search, or focuses the search field of the full search page. */
  open: (opener?: HTMLElement | null) => void;
  setScope: (scope?: SearchScopeValue) => void;
  fullSearch: RefObject<FullSearch>;
};

const SearchContext = createContext<SearchContextValue | null>(null);

function useSearch() {
  const search = useContext(SearchContext);
  if (!search) throw new Error("Search controls must be rendered inside SearchProvider");
  return search;
}

export function SearchProvider({ collections, children }: { collections: Collection | null; children: ReactNode }) {
  const path = usePathname();
  const fullSearch = useRef<FullSearch>({ pending: false });
  const portable = useRef<PortableSearchHandle>(null);
  const [scope, setScope] = useState<SearchScopeValue>();

  const open = useCallback(
    (opener?: HTMLElement | null) => {
      if (fullSearch.current.focus) fullSearch.current.focus();
      // The full search input mounts asynchronously after the index schema loads.
      else if (path === "/search") fullSearch.current.pending = true;
      else portable.current?.open(opener);
    },
    [path],
  );

  useEffect(() => {
    if (path !== "/search") fullSearch.current.pending = false;
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "k" ||
        (event.target instanceof HTMLElement && event.target.isContentEditable) ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([data-search-panel])')
      )
        return;

      event.preventDefault();
      if (!event.repeat) open();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [path, open]);

  return (
    <SearchContext.Provider value={{ open, setScope, fullSearch }}>
      {children}
      {/* Query, filters and scope belong to a page: following a result starts afresh, and closes the search. */}
      {path !== "/search" && <PortableSearch key={path} ref={portable} collections={collections} scope={scope} />}
    </SearchContext.Provider>
  );
}

/** Declares the starting scope for the page it is rendered on. */
export function SearchScope({ collection, pageType }: SearchScopeValue) {
  const { setScope } = useSearch();
  useEffect(() => {
    setScope({ collection, pageType });
    return () => setScope(undefined);
  }, [setScope, collection, pageType]);
  return null;
}

/** Lets the full search page answer the header button and Cmd-K with its own field. */
export function useFullSearchFocus(focus: () => void) {
  const { fullSearch } = useSearch();
  useEffect(() => {
    const search = fullSearch.current;
    search.focus = focus;
    if (search.pending) {
      search.pending = false;
      focus();
    }
    return () => {
      if (search.focus === focus) search.focus = undefined;
    };
  }, [fullSearch, focus]);
}

/**
 * A button that opens the search. Until the page is interactive, and in a new tab, it is a link to the full search page,
 * so that an early tap on a slow connection is never lost.
 */
export function SearchTrigger({ className, children }: { className?: string; children: ReactNode }) {
  const { open } = useSearch();
  const path = usePathname();
  return (
    <Link
      href="/search"
      prefetch={false}
      // biome-ignore lint/a11y/useSemanticElements: a button element could not fall back to a link.
      role="button"
      data-search-trigger=""
      className={className}
      aria-haspopup={path === "/search" ? undefined : "dialog"}
      aria-keyshortcuts="Meta+K"
      onKeyDown={(event) => {
        if (event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) event.currentTarget.click();
      }}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const menu = event.currentTarget.closest("dialog");
        if (!menu) return open(event.currentTarget);
        // The mobile menu makes the rest of the page inert, so it has to go before the search field can take focus.
        menu.close();
        const triggers = document.querySelectorAll<HTMLElement>("[data-search-trigger]");
        open([...triggers].find((trigger) => trigger.getClientRects().length));
      }}
    >
      {children}
    </Link>
  );
}
