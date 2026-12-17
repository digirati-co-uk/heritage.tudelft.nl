"use client";

import { TYPESENSE_COLLECTION_NAME, typesenseServerConfig } from "@/search";
import { createSeed, getSessionJSON, setSessionJSON } from "@/search-session";
import { getValue } from "@iiif/helpers";
import type { InternationalString } from "@iiif/presentation-3";
import { block } from "@page-blocks/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Box } from "../blocks/Box";
import { usePageTypeLabel } from "../search/SearchFilters";

const mainTypes = ["Object", "Exhibition", "Collection", "Publication"];
const gridSizeClassNames = {
  small: "grid-cols-2 md:grid-cols-4",
  medium: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  large: "grid-cols-1 md:grid-cols-2",
};
const colorClassNames = [
  "bg-orange-500",
  "bg-yellow-400",
  "bg-orange-400",
  "bg-green-500",
  "bg-blue-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-purple-400",
] as const;
const categoryColorKeys = ["object", "exhibition", "collection", "publication"] as const;
const defaultCategoryColors = {
  object: "bg-orange-500",
  exhibition: "bg-green-500",
  collection: "bg-blue-500",
  publication: "bg-purple-400",
} satisfies Record<CategoryColorKey, ColorClassName>;

type HomepageSearchSize = keyof typeof gridSizeClassNames;
type ColorClassName = (typeof colorClassNames)[number];
type CategoryColorKey = (typeof categoryColorKeys)[number];
type CategoryColors = Record<CategoryColorKey, ColorClassName>;
type HomepageSearchColorOptions = {
  useCategoryColors: boolean;
  categoryColors: CategoryColors;
};

type HomepageHit = {
  id: string;
  type: string;
  thumbnail?: string;
  label: string;
  full_label?: InternationalString;
  slug: string;
};

export function HomepageSearch({
  count = 8,
  includeMainCategories = true,
  useCategoryColors = false,
  objectColor = defaultCategoryColors.object,
  exhibitionColor = defaultCategoryColors.exhibition,
  collectionColor = defaultCategoryColors.collection,
  publicationColor = defaultCategoryColors.publication,
  randomizeCategorySlots = false,
  showShuffle = true,
  size = "small",
  title = "From our collection",
}: {
  count?: number;
  includeMainCategories?: boolean;
  useCategoryColors?: boolean;
  objectColor?: ColorClassName;
  exhibitionColor?: ColorClassName;
  collectionColor?: ColorClassName;
  publicationColor?: ColorClassName;
  randomizeCategorySlots?: boolean;
  showShuffle?: boolean;
  size?: HomepageSearchSize;
  title?: string;
}) {
  const t = useTranslations();
  const [hits, setHits] = useState<HomepageHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [shuffle, setShuffle] = useState(0);
  const colorOptions = {
    useCategoryColors,
    categoryColors: {
      object: objectColor,
      exhibition: exhibitionColor,
      collection: collectionColor,
      publication: publicationColor,
    },
  };

  useEffect(() => {
    // Persist only the visible cards. Repeating a seeded query can still return different records.
    const key = `homepage:${TYPESENSE_COLLECTION_NAME}:${count}:${includeMainCategories}:${randomizeCategorySlots}`;
    const cached = !shuffle && getSessionJSON<HomepageHit[]>(key);
    if (cached && Array.isArray(cached) && cached.length) {
      setHits(cached);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    getHomepageHits(signal, count, includeMainCategories, randomizeCategorySlots, createSeed())
      .then(async (cards) => {
        if (!cards.length) throw new Error("No homepage results");
        const collections = cards.filter((card) => card.type === "Collection" && !card.thumbnail);
        if (collections.length) {
          // Use a member object as the cover when the collection has no image of its own.
          const covers = await searchCards(
            collections.map((card) => `type:=Object && collectionSlugs:=\`${card.slug}\``),
            1,
            signal,
          ).catch(() => []);
          collections.forEach((card, i) => {
            card.thumbnail = covers[i]?.[0]?.thumbnail;
          });
        }
        if (signal.aborted) return;
        setHits(cards);
        setSessionJSON(key, cards);
      })
      .catch((error) => {
        if (!signal.aborted) {
          console.error("Failed to fetch homepage search results", error);
          setFailed(true);
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [count, includeMainCategories, randomizeCategorySlots, shuffle]);

  return (
    <section data-homepage-search="" aria-busy={loading} className="mb-12 mt-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="text-2xl md:text-3xl font-medium">{title}</h2>
        {showShuffle ? (
          <button
            className="inline-flex shrink-0 items-center gap-2 rounded bg-[#1d1f71] px-4 py-2.5 font-mono text-sm uppercase text-white hover:bg-black disabled:opacity-50"
            disabled={loading}
            onClick={() => setShuffle((value) => value + 1)}
            type="button"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c1.5 0 2.7-1.2 4-3M14 9c1.3-1.8 2.5-3 4-3h3m-4-4 4 4-4 4" />
            </svg>
            {t("Shuffle")}
          </button>
        ) : null}
      </div>
      {failed && <p role="alert">{t("Search unavailable")}</p>}
      <div className={`grid ${gridSizeClassNames[size]} motion-safe:transition-opacity ${loading ? "opacity-50" : ""}`}>
        {loading &&
          !hits.length &&
          Array.from({ length: count }, (_, i) => (
            <div
              key={i}
              aria-hidden="true"
              className="cut-corners aspect-square bg-gray-100 motion-safe:animate-pulse"
            />
          ))}
        {hits.map((hit) => (
          <SearchHitHomepage
            backgroundColor={colorForHit(hit, colorOptions)}
            hit={hit}
            key={hit.id || hit.slug}
            size={size}
          />
        ))}
      </div>
    </section>
  );
}

async function searchCards(filters: string[], count: number, signal: AbortSignal) {
  const {
    nodes: [node],
    apiKey,
  } = typesenseServerConfig;
  if (!node) throw new Error("Missing search server");
  const response = await fetch(`${node.protocol}://${node.host}:${node.port}/multi_search`, {
    method: "POST",
    signal,
    headers: { "X-TYPESENSE-API-KEY": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      searches: filters.map((filter_by) => ({
        collection: TYPESENSE_COLLECTION_NAME,
        q: "*",
        query_by: "label",
        filter_by,
        per_page: count,
        sort_by: "_rand():asc",
        include_fields: "id,type,slug,thumbnail,label,full_label",
      })),
    }),
  });
  if (!response.ok) throw new Error(response.statusText);
  const { results }: { results: Array<{ hits?: Array<{ document: HomepageHit }>; error?: string }> } =
    await response.json();
  return results.map((result) => {
    if (result.error) throw new Error(result.error);
    return uniqueHits((result.hits ?? []).map((hit) => hit.document));
  });
}

async function getHomepageHits(
  signal: AbortSignal,
  count: number,
  includeMainCategories: boolean,
  randomizeCategorySlots: boolean,
  seed: number,
) {
  const requiredTypes = getRequiredTypes(count, includeMainCategories, randomizeCategorySlots, seed);

  if (requiredTypes.length === 0) {
    return (await searchCards([""], count, signal))[0] ?? [];
  }

  const categoryHitCounts = getCategoryHitCounts(count, requiredTypes.length, randomizeCategorySlots, seed);
  const categoryHits = await searchCards(
    requiredTypes.map((type) => `type:=${type}`),
    count,
    signal,
  );
  const allocatedHits = categoryHits.flatMap((hits, index) => hits.slice(0, categoryHitCounts[index] || 0));
  const overflowHits = categoryHits.flatMap((hits, index) => hits.slice(categoryHitCounts[index] || 0));
  const hits = uniqueHits([...allocatedHits, ...shuffleWithSeed(overflowHits, seed + count * 3001)]).slice(0, count);

  return randomizeCategorySlots ? shuffleWithSeed(hits, seed + count * 1009) : hits;
}

function getRequiredTypes(
  count: number,
  includeMainCategories: boolean,
  randomizeCategorySlots: boolean,
  seed: number,
) {
  if (!includeMainCategories) return [];

  const types = randomizeCategorySlots ? shuffleWithSeed(mainTypes, seed + count * 2003) : mainTypes;

  return types.slice(0, Math.min(count, mainTypes.length));
}

function getCategoryHitCounts(count: number, categoryCount: number, randomizeCategorySlots: boolean, seed: number) {
  const baseCount = Math.floor(count / categoryCount);
  const remainder = count % categoryCount;
  const counts = Array.from({ length: categoryCount }, () => baseCount);
  const indexes = Array.from({ length: categoryCount }, (_, index) => index);
  const extraIndexes = randomizeCategorySlots ? shuffleWithSeed(indexes, seed + count * 4001) : indexes;

  for (const index of extraIndexes.slice(0, remainder)) {
    counts[index] = (counts[index] || 0) + 1;
  }

  return counts;
}

function uniqueHits(hits: HomepageHit[]) {
  const seen = new Set<string>();

  return hits.filter((hit) => {
    const key = hit.id || hit.slug;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function shuffleWithSeed<T>(items: readonly T[], seed: number) {
  const shuffled = [...items];
  const random = seededRandom(seed);

  for (let index = shuffled.length - 1; index > 0; index--) {
    const randomIndex = Math.floor(random() * (index + 1));
    const current = shuffled[index];
    const replacement = shuffled[randomIndex];

    if (current === undefined || replacement === undefined) continue;

    shuffled[index] = replacement;
    shuffled[randomIndex] = current;
  }

  return shuffled;
}

function seededRandom(seed: number) {
  let value = seed || 1;

  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function SearchHitHomepage({
  backgroundColor,
  hit,
  size,
}: {
  backgroundColor: ColorClassName;
  hit: HomepageHit;
  size: HomepageSearchSize;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const pageType = usePageTypeLabel();
  const [imageFailed, setImageFailed] = useState(false);
  const image = imageFailed
    ? undefined
    : hit.thumbnail?.replace(
        /^(https:\/\/(?:apex\.)?dlc\.services\/thumbs\/.+\/full\/)[^/]+(\/0\/default\.jpg)$/,
        "$1!1024,1024$2",
      );
  return (
    <Box
      link={`/${hit.slug}`}
      small={size === "small"}
      backgroundColor={backgroundColor}
      onImageError={() => setImageFailed(true)}
      className={`motion-safe:animate-[search-fade_320ms_ease-out] ${image ? "[&>a]:bg-black/35 [&>a]:text-shadow-md" : ""}`}
      backgroundImage={image}
      dark={!image}
      title={getValue(hit.full_label, { language: locale }) || hit.label || t("Untitled")}
      type={pageType(hit.type)}
    />
  );
}

function colorForHit(hit: HomepageHit, { categoryColors, useCategoryColors }: HomepageSearchColorOptions) {
  const category = categoryKey(hit.type);

  if (useCategoryColors && category) {
    return categoryColors[category];
  }

  return colorClassNames[colorIndex(hit)] || defaultCategoryColors.object;
}

function categoryKey(type: string): CategoryColorKey | undefined {
  const value = type.toLowerCase();

  if (value === "manifest" || value === "manifests" || value === "objects") {
    return "object";
  }
  if (value === "exhibitions") return "exhibition";
  if (value === "collections") return "collection";
  if (value === "publications") return "publication";
  if (categoryColorKeys.includes(value as CategoryColorKey)) {
    return value as CategoryColorKey;
  }
}

function colorIndex(hit: HomepageHit) {
  const value = hit.id || hit.slug || hit.label;
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash + value.charCodeAt(i)) % colorClassNames.length;
  }
  return hash;
}

const colorSchema = z.enum(colorClassNames);

export const HomepageSearchBlock = block(
  {
    label: "Homepage search",
    props: z.object({
      title: z.string().optional(),
      count: z.number().int().min(1).max(24).optional(),
      includeMainCategories: z.boolean().optional(),
      useCategoryColors: z.boolean().optional(),
      objectColor: colorSchema.optional(),
      exhibitionColor: colorSchema.optional(),
      collectionColor: colorSchema.optional(),
      publicationColor: colorSchema.optional(),
      randomizeCategorySlots: z.boolean().optional(),
      showShuffle: z.boolean().optional(),
      size: z.enum(["small", "medium", "large"]).optional(),
    }),
  },
  HomepageSearch,
);
