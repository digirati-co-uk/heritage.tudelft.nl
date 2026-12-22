"use client";

import { type SearchFields, createTypesense } from "@/search";
import { type ComponentProps, useEffect, useMemo, useState } from "react";
import { InstantSearch } from "react-instantsearch";
import { SearchLoading, SearchUnavailable } from "./SearchControls";

type TypesenseSearch = Awaited<ReturnType<typeof createTypesense>>;
type InstantSearchProps = ComponentProps<typeof InstantSearch>;

type SearchWrapperChildren = React.ReactNode | ((facets: string[], options: TypesenseSearch) => React.ReactNode);

export function SearchWrapper({
  children,
  routing,
  initialState,
  randomizeEmpty = true,
}: {
  children: SearchWrapperChildren;
  routing?: boolean | ((fields: SearchFields, facets: string[]) => InstantSearchProps["routing"]);
  initialState?: (fields: SearchFields) => NonNullable<InstantSearchProps["initialUiState"]>[string];
  randomizeEmpty?: boolean;
}) {
  const [search, setSearch] = useState<TypesenseSearch | null>(null);
  const [error, setError] = useState(false);
  const searchRouting = useMemo(
    () => (search && typeof routing === "function" ? routing(search.fields, search.facets) : routing === true),
    [routing, search],
  );

  useEffect(() => {
    let mounted = true;
    let cancel: (() => void) | undefined;
    createTypesense({ randomizeEmpty })
      .then((nextSearch) => {
        if (mounted) {
          cancel = nextSearch.cancel;
          setSearch(nextSearch);
        }
      })
      .catch((err) => {
        console.error("Failed to initialize search", err);
        if (mounted) setError(true);
      });

    return () => {
      mounted = false;
      cancel?.();
    };
  }, [randomizeEmpty]);

  if (error) return <SearchUnavailable />;
  if (!search) return <SearchLoading />;

  return (
    <InstantSearch
      searchClient={search.client.searchClient}
      indexName={search.index}
      routing={searchRouting}
      initialUiState={initialState ? { [search.index]: initialState(search.fields) } : undefined}
      future={{ preserveSharedStateOnUnmount: true }}
    >
      {typeof children === "function" ? children(search.facets, search) : children}
    </InstantSearch>
  );
}
