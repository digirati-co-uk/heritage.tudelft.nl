import { type RefObject, createContext } from "react";

/** What a search opened from the current page starts within. Visitors can remove it like any other filter. */
export type SearchScopeValue = {
  /** Slug of an indexed collection, such as `collections/mgm`. */
  collection?: string;
  pageType?: "Publication" | "Exhibition";
};

export type FullSearch = {
  focus?: () => void;
  pending: boolean;
};

type SearchContextValue = {
  /** Opens the portable search, or focuses the search field of the full search page. */
  open: (opener?: HTMLElement | null) => void;
  setScope: (scope?: SearchScopeValue) => void;
  fullSearch: RefObject<FullSearch>;
};

// Keep the context identity stable when Vite reloads the provider or a consuming route.
export const SearchContext = createContext<SearchContextValue | null>(null);
