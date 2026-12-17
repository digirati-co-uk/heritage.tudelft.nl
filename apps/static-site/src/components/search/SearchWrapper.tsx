"use client";

import { type SearchFields, createTypesense } from "@/search";
import { useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useMemo, useState } from "react";
import { InstantSearch } from "react-instantsearch";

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
  const t = useTranslations();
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

  if (error)
    return (
      <p className="p-4 text-red-800" role="alert">
        {t("Search unavailable")}
      </p>
    );
  if (!search)
    return (
      <>
        <div aria-hidden="true" className="search-progress" />
        <output className="block p-4">{t("Searching collections")}</output>
      </>
    );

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
