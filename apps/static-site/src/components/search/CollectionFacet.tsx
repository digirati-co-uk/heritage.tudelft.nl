"use client";

import { getValue } from "@iiif/helpers";
import type { Collection } from "@iiif/presentation-3";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { useInstantSearch, useRefinementList } from "react-instantsearch";
import { SearchIcon } from "./SearchControls";
import {
  type CollectionGraph,
  collectionGraph,
  descendantsOf,
  deselectCollection,
  selectionState,
  toggleCollection,
} from "./collectionSelection";
import { scopeFromFilter } from "./searchState";

export type CollectionNode = {
  slug: string;
  label: Collection["label"];
  color?: string;
  ancestors: string[];
  children: CollectionNode[];
};

export function useCollectionTree(featured: Collection | null, collection?: Collection, slug?: string) {
  return useMemo(() => {
    const bySlug = new Map<string, CollectionNode>();

    function visit(
      resource: Collection | Collection["items"][number],
      color?: string,
      ancestors: string[] = [],
    ): CollectionNode[] {
      const key = resource === collection && slug ? slug : resource["hss:slug"];
      if (!key || ancestors.includes(key)) return [];
      const background = resource.background || color || "#f3ce49";
      const nested = resource.items as Collection["items"] | undefined;
      const node: CollectionNode = {
        slug: key,
        label: resource.label,
        color: background,
        ancestors,
        children: (nested ?? [])
          .filter((item) => item.type === "Collection" || /^(publications|exhibitions)\//.test(item["hss:slug"] ?? ""))
          .flatMap((item) => visit(item, background, [...ancestors, key])),
      };
      if (!bySlug.has(key)) bySlug.set(key, node);
      return [node];
    }

    const roots = (featured?.items ?? []).flatMap((item) => visit(item));
    if (collection && !bySlug.has(slug ?? collection["hss:slug"])) roots.push(...visit(collection));
    return { roots, bySlug, graph: collectionGraph(roots) };
  }, [featured, collection, slug]);
}

type FacetItem = ReturnType<typeof useRefinementList>["items"][number];

type FilterNode = Omit<CollectionNode, "children"> & { children: FilterNode[]; title: string };

/** Reads and changes the complete hierarchical collection selection held in the search state. */
export function useCollectionSelection(attribute: string, graph: CollectionGraph) {
  const { indexUiState, setIndexUiState } = useInstantSearch();
  const values = indexUiState.refinementList?.[attribute];
  // A collection page starts with one scope filter. Show that same branch
  // checked, without adding a second chip or changing the initial search URL.
  const scope = !values?.length && scopeFromFilter(indexUiState.configure?.filters);
  const key = values?.join("\n") ?? "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: the joined values identify the selection.
  const selected = useMemo<ReadonlySet<string>>(
    () => new Set(scope ? [scope, ...descendantsOf(graph, scope)] : values),
    [graph, key, scope],
  );
  const update = useCallback(
    (change: (current: string[]) => string[]) =>
      setIndexUiState((state) => ({
        ...state,
        // Convert the initial constraint into editable refinements on the first
        // change. Keeping it as an AND filter would silently exclude other branches.
        configure: scope ? { ...state.configure, filters: undefined } : state.configure,
        refinementList: {
          ...state.refinementList,
          [attribute]: change(scope ? [...selected] : (state.refinementList?.[attribute] ?? [])),
        },
        page: undefined,
      })),
    [attribute, scope, selected, setIndexUiState],
  );
  return {
    selected,
    toggle: useCallback((slug: string) => update((current) => toggleCollection(graph, current, slug)), [graph, update]),
    remove: useCallback(
      (slug: string) => update((current) => deselectCollection(graph, current, slug)),
      [graph, update],
    ),
  };
}

function Branch({
  node,
  term,
  items,
  graph,
  selected,
  toggle,
}: {
  node: FilterNode;
  term: string;
  items: Map<string, FacetItem>;
  graph: CollectionGraph;
  selected: ReadonlySet<string>;
  toggle: (value: string) => void;
}) {
  const t = useTranslations();
  const state = selectionState(graph, selected, node.slug);
  // Partly selected branches start open so the remaining selections are visible.
  const [open, setOpen] = useState(state === "some");
  const expanded = open || Boolean(term);
  const item = items.get(node.slug);

  return (
    <li className="text-black" style={{ backgroundColor: node.color }}>
      <div className="flex items-center bg-white/25 hover:bg-white/40">
        {node.children.length > 0 && (
          <button
            type="button"
            className="flex min-h-10 w-8 shrink-0 items-center justify-center hover:bg-black/10 focus-visible:outline focus-visible:-outline-offset-2"
            aria-label={t("Toggle subcollections", { title: node.title })}
            aria-expanded={expanded}
            onClick={() => setOpen(!expanded)}
            disabled={Boolean(term)}
          >
            <SearchIcon name={expanded ? "up" : "down"} className="size-4" />
          </button>
        )}
        <label
          className={`flex min-h-10 flex-1 cursor-pointer items-center justify-between gap-2 px-2 py-1.5 ${node.children.length ? "" : "ps-8"}`}
        >
          <span className="min-w-0 break-words">
            {node.title} {item && <span className="tabular-nums">({item.count})</span>}
          </span>
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-[#1d1f71]"
            value={node.slug}
            data-selection={state}
            ref={(input) => {
              if (input) input.indeterminate = state === "some";
            }}
            checked={state === "all"}
            onChange={() => toggle(node.slug)}
          />
        </label>
      </div>
      {expanded && node.children.length > 0 && (
        <ul className="border-s border-black/20 ps-3 ms-3">
          {node.children.map((child) => (
            <Branch
              key={child.slug}
              node={child}
              term={term}
              items={items}
              graph={graph}
              selected={selected}
              toggle={toggle}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function CollectionFacet({
  tree,
  attribute,
}: {
  tree: ReturnType<typeof useCollectionTree>;
  attribute: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [value, setValue] = useState("");
  const term = value.trim().toLocaleLowerCase(locale);
  const { selected, toggle } = useCollectionSelection(attribute, tree.graph);
  const { items } = useRefinementList({
    attribute,
    operator: "or",
    limit: Math.max(100, tree.bySlug.size),
    sortBy: ["name:asc"],
  });
  const byValue = new Map(items.map((item) => [item.value, item]));
  const additional: CollectionNode[] = items
    .filter((item) => !tree.bySlug.has(item.value))
    .map(({ value }) => ({
      slug: value,
      label: { none: [value.split("/").at(-1)?.replaceAll("-", " ") || value] },
      ancestors: [],
      children: [],
    }));

  function filter(node: CollectionNode, include = false): FilterNode[] {
    const title = getValue(node.label, { language: locale, fallbackLanguages: ["nl", "en"] }) || node.slug;
    const matches = include || title.toLocaleLowerCase(locale).includes(term);
    const children = node.children.flatMap((child) => filter(child, matches));
    return matches || children.length ? [{ ...node, title, children }] : [];
  }

  const visible = [...tree.roots, ...additional].flatMap((node) => filter(node));
  return (
    <details open className="border-b border-black/30">
      <summary className="cursor-pointer px-3 py-3 font-bold uppercase">{t("Collections")}</summary>
      <div className="p-2 pt-0">
        <label className="mb-2 flex items-center gap-1 bg-white px-2 focus-within:outline focus-within:outline-2 focus-within:outline-[#1d1f71]">
          <input
            type="search"
            aria-label={t("Search in collections")}
            placeholder={t("Search in collections")}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2 outline-none"
          />
          <SearchIcon name="search" className="size-4 shrink-0" />
        </label>
        {visible.length > 0 ? (
          <ul className="space-y-px text-sm font-medium">
            {visible.map((node) => (
              <Branch
                key={node.slug}
                node={node}
                term={term}
                items={byValue}
                graph={tree.graph}
                selected={selected}
                toggle={toggle}
              />
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-sm">{t("No results found")}</p>
        )}
      </div>
    </details>
  );
}
