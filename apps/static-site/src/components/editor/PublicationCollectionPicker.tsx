"use client";

import type { BoxSearchResponse } from "@/blocks/sources/box-source";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

export type PublicationCollection = { slug: string; title: string };

export function PublicationCollectionPicker({
  selected,
  onChange,
}: {
  selected: PublicationCollection[];
  onChange: (selected: PublicationCollection[]) => void;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PublicationCollection[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "loaded" | "error">("idle");
  const available = results.filter((result) => !selected.some(({ slug }) => slug === result.slug));

  useEffect(() => {
    if (!query.trim()) return;

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      const params = new URLSearchParams({ type: "collection", q: query.trim(), locale });
      try {
        const response = await fetch(`/api/box?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load collections");
        const data: BoxSearchResponse = await response.json();
        if (controller.signal.aborted) return;
        setResults(data.results.map(({ title, link }) => ({ title, slug: link.slice(1) })));
        setStatus("loaded");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 250);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [locale, query]);

  return (
    <div className="space-y-2">
      <label htmlFor="publication-collection-search" className="block text-sm font-medium">
        {t("Show on collection pages")}
      </label>
      {selected.length > 0 && (
        <ul className="space-y-2">
          {selected.map(({ slug, title }) => (
            <li key={slug} className="flex items-center justify-between gap-2 rounded border border-gray-600 px-3 py-2">
              <span className="min-w-0 break-words">{title}</span>
              <button
                type="button"
                className="shrink-0 underline"
                aria-label={t("Remove collection", { title })}
                onClick={() => onChange(selected.filter((collection) => collection.slug !== slug))}
              >
                {t("Remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="publication-collection-search"
        type="search"
        placeholder={t("Search collections")}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setResults([]);
          setStatus(event.target.value.trim() ? "loading" : "idle");
        }}
        className="w-full rounded-md border border-gray-600 bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div role="status" className="text-sm">
        {status === "loading" && t("Searching collections")}
        {status === "error" && t("Could not load collections")}
        {status === "loaded" && available.length === 0 && t("No results found")}
      </div>
      {available.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded border border-gray-600">
          {available.map((collection) => (
            <li key={collection.slug}>
              <button
                type="button"
                className="w-full px-3 py-2 text-start hover:bg-gray-800 focus-visible:bg-gray-800"
                onClick={() => {
                  onChange([...selected, collection]);
                  setQuery("");
                  setResults([]);
                  setStatus("idle");
                }}
              >
                {collection.title}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
