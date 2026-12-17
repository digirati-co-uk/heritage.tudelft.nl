"use client";

import { TYPESENSE_COLLECTION_NAME, typesenseServerConfig } from "@/search";
import { createSeed, getSessionJSON, setSessionJSON } from "@/search-session";
import { getValue } from "@iiif/helpers";
import type { InternationalString } from "@iiif/presentation-3";
import { block } from "@page-blocks/react";
import { useLocale, useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { BoxView } from "../blocks/Box";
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

// A shuffle swaps the cards one after another in reading order: each slot's old card fades away over its new one.
const swapStaggerMs = 40;
const swapDurationMs = 320;
// How long a shuffle may wait for the new images before swapping anyway; late images then fade in on their own.
const swapImageWaitMs = 1200;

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
  animateShuffle = true,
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
  animateShuffle?: boolean;
  size?: HomepageSearchSize;
  title?: string;
}) {
  const t = useTranslations();
  const [hits, setHits] = useState<HomepageHit[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [shuffle, setShuffle] = useState(0);
  // The cards being replaced, kept slot by slot until their exit has played.
  const [leaving, setLeaving] = useState<HomepageHit[]>([]);
  // Read when results arrive, without restarting the request when they change.
  const shown = useRef<HomepageHit[]>([]);
  const animate = useRef(animateShuffle);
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
    const key = `homepage:v2:${TYPESENSE_COLLECTION_NAME}:${count}:${includeMainCategories}:${randomizeCategorySlots}`;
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
        if (signal.aborted) return;
        const previous = shown.current;
        if (animate.current && previous.length) {
          // Keep the current cards until the new images are ready, so each card arrives whole.
          await preloadImages(
            cards.map((card) => card.thumbnail),
            signal,
            swapImageWaitMs,
          );
          if (signal.aborted) return;
          if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setLeaving(previous);
        }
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

  useEffect(() => {
    shown.current = hits;
    animate.current = animateShuffle;
  }, [hits, animateShuffle]);

  useEffect(() => {
    if (!leaving.length) return;
    const timer = setTimeout(() => setLeaving([]), (leaving.length - 1) * swapStaggerMs + swapDurationMs + 100);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <section data-homepage-search="" aria-busy={loading} className="mb-12 mt-6">
      <div className="mb-6 flex items-center justify-between gap-4">
        <h2 className="text-2xl md:text-3xl font-medium">{title}</h2>
        {showShuffle ? (
          <button
            className="inline-flex shrink-0 items-center gap-2 rounded bg-[#1d1f71] px-4 py-2.5 font-mono text-sm uppercase text-white hover:bg-black disabled:opacity-50"
            disabled={loading}
            onClick={() => {
              // Busy from the click itself, so a second click or a reader never sees the old cards as settled.
              setLoading(true);
              setShuffle((value) => value + 1);
            }}
            type="button"
          >
            {/* Icon from Boxicons by Boxicons - https://github.com/box-icons/boxicons-core/blob/main/LICENSE */}
            <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M18 6h-2.59c-.53 0-1.04.21-1.41.59L4.59 16H2v2h2.59c.53 0 1.04-.21 1.41-.59L15.41 8H18v3l4-4l-4-4z"
              />
              <path
                fill="currentColor"
                d="M18 16h-1.59l-2.71-2.71l-1.41 1.41L15 17.41c.37.37.89.59 1.41.59H18v3l4-4l-4-4zM7.29 9.71L8.7 8.3L6.99 6.59C6.62 6.22 6.1 6 5.58 6H1.99v2h3.59z"
              />
            </svg>
            {t("Shuffle")}
          </button>
        ) : null}
      </div>
      {failed && <p role="alert">{t("Search unavailable")}</p>}
      <div
        className={`grid ${gridSizeClassNames[size]} ${animateShuffle ? "motion-safe:transition-opacity" : ""} ${loading ? "opacity-50" : ""}`}
      >
        {loading &&
          !hits.length &&
          Array.from({ length: count }, (_, i) => (
            <div
              key={i}
              aria-hidden="true"
              className="cut-corners aspect-square bg-gray-100 motion-safe:animate-pulse"
            />
          ))}
        {hits.map((hit, index) => {
          const previous = leaving[index];
          // The outgoing card keeps its key, so it stays the same element (image and all) while it fades away.
          const cards = previous && cardKey(previous) !== cardKey(hit) ? [hit, previous] : [hit];
          return (
            <div
              className="relative"
              key={index}
              style={{ "--homepage-swap-delay": `${index * swapStaggerMs}ms` } as CSSProperties}
            >
              {cards.map((card) => (
                <SearchHitHomepage
                  backgroundColor={colorForHit(card, colorOptions)}
                  hit={card}
                  intro={!shuffle}
                  key={cardKey(card)}
                  leaving={card !== hit}
                  size={size}
                />
              ))}
            </div>
          );
        })}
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

function cardKey(hit: HomepageHit) {
  return hit.id || hit.slug;
}

/** Load and decode the images, giving up when the wait runs out or the request is cancelled. */
function preloadImages(sources: Array<string | undefined>, signal: AbortSignal, timeout: number) {
  const images = sources.flatMap((src) => {
    if (!src) return [];
    const image = new Image();
    image.decoding = "async";
    image.src = src;
    return [image];
  });
  return new Promise<HTMLImageElement[]>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      // Resolve with the images so they stay referenced, and cached, until the cards render them.
      resolve(images);
    };
    const timer = setTimeout(done, timeout);
    signal.addEventListener("abort", done);
    Promise.allSettled(images.map((image) => image.decode())).then(done);
  });
}

function SearchHitHomepage({
  backgroundColor,
  hit,
  intro,
  leaving,
  size,
}: {
  backgroundColor: ColorClassName;
  hit: HomepageHit;
  intro: boolean;
  leaving: boolean;
  size: HomepageSearchSize;
}) {
  const locale = useLocale();
  const t = useTranslations();
  const pageType = usePageTypeLabel();
  const [imageFailed, setImageFailed] = useState(false);
  const image = imageFailed ? undefined : hit.thumbnail;
  return (
    <BoxView
      link={`/${hit.slug}`}
      small={size === "small"}
      backgroundColor={backgroundColor}
      onImageError={() => setImageFailed(true)}
      className={`${intro ? "motion-safe:animate-[search-fade_320ms_ease-out]" : ""} ${leaving ? "homepage-card-leaving pointer-events-none absolute inset-0 z-10" : ""} ${image ? "[&>:last-child]:bg-black/35 [&>:last-child]:text-shadow-md" : ""}`}
      backgroundImage={image}
      fallbackType={hit.type}
      decorative={leaving}
      fadeInImage
      fullHeight={leaving}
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
      animateShuffle: z.boolean().optional(),
      size: z.enum(["small", "medium", "large"]).optional(),
    }),
  },
  HomepageSearch,
);
