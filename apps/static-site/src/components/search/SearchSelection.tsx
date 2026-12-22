"use client";

import type { SearchFields } from "@/search";
import { getValue } from "@iiif/helpers";
import { useLocale, useTranslations } from "next-intl";
import { useConnector, useCurrentRefinements, useInstantSearch } from "react-instantsearch";
import { useCollectionSelection, type useCollectionTree } from "./CollectionFacet";
import { SearchIcon } from "./SearchControls";
import { usePageTypeLabel } from "./SearchFilters";
import { selectionChips } from "./collectionSelection";
import { connectScope, scopeFromFilter } from "./searchState";

export function SearchSelection({
  fields,
  tree,
  onBeforeRemove,
}: {
  fields: SearchFields;
  tree: ReturnType<typeof useCollectionTree>;
  /** Called while the clicked button is still there, to move focus somewhere that stays. */
  onBeforeRemove?: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const pageTypeLabel = usePageTypeLabel();
  const { items, refine } = useCurrentRefinements({ excludedAttributes: ["query", "year", fields.collections] });
  const { indexUiState, setIndexUiState } = useInstantSearch();
  const collections = useCollectionSelection(fields.collections, tree.graph);
  useConnector(connectScope);

  const scope = scopeFromFilter(indexUiState.configure?.filters);
  const period = indexUiState.range?.year;
  const collectionLabel = (slug: string) => {
    const node = tree.bySlug.get(slug);
    return getValue(node?.label, { language: locale, fallbackLanguages: ["nl", "en"] }) || slug;
  };
  const refinementChips = items.flatMap((item) =>
    item.refinements.map((refinement) => ({
      key: `${item.attribute}:${refinement.value}`,
      title: item.attribute === fields.pageType ? pageTypeLabel(refinement.label) : refinement.label,
      color: undefined as string | undefined,
      remove: () => refine(refinement),
    })),
  );
  // One chip per top-most selected collection, so a partly selected parent shows its remaining children.
  const collectionChips = selectionChips(tree.graph, collections.selected)
    .filter((slug) => slug !== scope)
    .map((slug) => ({
      key: `${fields.collections}:${slug}`,
      title: collectionLabel(slug),
      color: tree.bySlug.get(slug)?.color,
      remove: () => collections.remove(slug),
    }));
  const isPageType = ({ key }: { key: string }) => key.startsWith(`${fields.pageType}:`);
  const chips = [
    ...refinementChips.filter(isPageType),
    ...collectionChips,
    ...refinementChips.filter((chip) => !isPageType(chip)),
  ];
  if (scope) {
    chips.unshift({
      key: "scope",
      title: t("Search within collection", { title: collectionLabel(scope) }),
      color: tree.bySlug.get(scope)?.color,
      remove: () =>
        setIndexUiState((state) => ({
          ...state,
          configure: { ...state.configure, filters: undefined },
          page: undefined,
        })),
    });
  }
  if (period) {
    const [from, to] = period.split(":");
    const title =
      from && to
        ? `${from}–${to}`
        : from
          ? t("Search from year", { year: from })
          : t("Search to year", { year: to ?? "" });
    chips.push({
      key: "year",
      title,
      color: undefined,
      remove: () => setIndexUiState((state) => ({ ...state, range: undefined, page: undefined })),
    });
  }

  if (!chips.length) return null;

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t("Search active filters")}>
      {chips.map(({ key, title, color, remove }) => (
        <li key={key} className="max-w-full">
          <button
            type="button"
            onClick={() => {
              onBeforeRemove?.();
              remove();
            }}
            aria-label={t("Remove collection", { title })}
            className="flex min-h-10 max-w-full items-center gap-1.5 rounded bg-gray-200 px-2.5 text-start text-sm font-medium text-black hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ backgroundColor: color }}
          >
            <span className="min-w-0 break-words">{title}</span>
            <SearchIcon name="close" className="size-4 shrink-0" />
          </button>
        </li>
      ))}
      {chips.length > 1 && (
        <li>
          <button
            type="button"
            className="min-h-10 px-2 text-sm underline underline-offset-4"
            onClick={() => {
              onBeforeRemove?.();
              setIndexUiState({ query: indexUiState.query });
            }}
          >
            {t("Clear filters")}
          </button>
        </li>
      )}
    </ul>
  );
}
