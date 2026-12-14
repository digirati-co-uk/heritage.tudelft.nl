import { Link } from "@/i18n/navigation";
import { getValue } from "@iiif/helpers";
import type { Collection, InternationalString } from "@iiif/presentation-3";
import { useLocale, useTranslations } from "next-intl";
import type { Ref } from "react";
import { Highlight, Snippet, type useHits } from "react-instantsearch";
import { AutoLanguage } from "../pages/AutoLanguage";
import type { CollectionNode } from "./CollectionFacet";
import { usePageTypeLabel } from "./SearchFilters";

export type SearchRecord = {
  partOf?: Collection["partOf"];
  background?: string;
  type: string;
  pageType?: string;
  objectType?: string[];
  totalItems?: number;
  collectionSlugs?: string[];
  thumbnail?: string;
  label: string;
  full_label?: InternationalString;
  slug: string;
  summary?: string;
  full_summary?: InternationalString;
  plaintext?: string;
  collections?: string[];
};

type Hit = ReturnType<typeof useHits<SearchRecord>>["items"][number];

export function SearchHit({
  hit,
  collections,
  compact = false,
  titleRef,
}: {
  hit: Hit;
  collections: ReadonlyMap<string, CollectionNode>;
  compact?: boolean;
  titleRef?: Ref<HTMLAnchorElement>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const pageTypeLabel = usePageTypeLabel();
  const url = `/${hit.slug}`;
  const title = getValue(hit.full_label, { language: locale }) || hit.label || t("Untitled");
  const summary = (getValue(hit.full_summary, { language: locale }) || hit.summary)?.replace(/<[^>]*>/g, " ").trim();
  const plaintext = hit._snippetResult?.plaintext;
  const matchedPlaintext = plaintext && "matchLevel" in plaintext && plaintext.matchLevel !== "none";
  const closestCollection = (hit.type === "Publication" ? (hit.collectionSlugs ?? []) : (hit.collections ?? []))
    .map((slug) => collections.get(slug))
    .filter((node) => node !== undefined)
    .sort((a, b) => b.ancestors.length - a.ancestors.length)[0];
  const parents = hit.partOf?.length
    ? hit.partOf.map((parent) => ({
        slug: parent["hss:slug"] || /^.*\/(collections\/.+)\/collection\.json$/.exec(parent.id)?.[1],
        label: parent.label,
        color: parent.background,
      }))
    : (closestCollection ? [...closestCollection.ancestors, closestCollection.slug] : (hit.collections ?? [])).map(
        (slug) => ({
          slug,
          label: collections.get(slug)?.label,
          color: collections.get(slug)?.color,
        }),
      );
  const hasPath = Boolean(hit.partOf?.length || closestCollection);
  let color = hit.background || "var(--card-color, #f3ce49)";

  return (
    <article
      className={`flex items-start gap-3 px-3 py-4 text-black hover:bg-black/5 focus-within:bg-white focus-within:shadow-[inset_4px_0_0_#1d1f71] ${compact ? "sm:gap-5" : "sm:gap-6 sm:px-5"}`}
    >
      <div className={`cut-corners aspect-square shrink-0 bg-gray-300 ${compact ? "w-16 sm:w-24" : "w-20 sm:w-32"}`}>
        {hit.thumbnail && <img src={hit.thumbnail} className="size-full object-cover" loading="lazy" alt="" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-xs uppercase">{pageTypeLabel(hit.pageType || hit.type)}</p>
        <h3
          className={`mt-1 break-words font-medium leading-tight ${compact ? "text-base md:text-lg" : "text-lg sm:text-2xl"}`}
        >
          <Link
            ref={titleRef}
            href={url}
            className="scroll-mt-24 underline-offset-2 hover:underline focus:underline focus:decoration-2 focus:decoration-[#1d1f71] focus:outline-none"
          >
            {title === hit.label && hit._highlightResult?.label ? <Highlight attribute="label" hit={hit} /> : title}
          </Link>
        </h3>
        {hit.type === "Collection" && typeof hit.totalItems === "number" && (
          <p className="mt-1 text-sm">{t("Items in collection", { count: hit.totalItems })}</p>
        )}
        {hit.objectType?.length ? <p className="mt-1 text-sm">{hit.objectType.join(" · ")}</p> : null}
        {(summary || matchedPlaintext) && (
          <p
            className={`mt-1 max-w-prose break-words text-gray-800 ${compact ? "line-clamp-2 text-sm" : "line-clamp-3"}`}
          >
            {summary === hit.summary && summary && hit._snippetResult?.summary ? (
              <Snippet hit={hit} attribute="summary" />
            ) : (
              summary || <Snippet hit={hit} attribute="plaintext" />
            )}
          </p>
        )}
        {parents.some(({ slug }) => slug && slug !== "featured") && (
          <nav aria-label={t("Part of collections")} className="mt-2 text-xs">
            <ol className="flex flex-wrap items-center gap-1.5">
              {parents
                .filter(({ slug }) => slug && slug !== "featured")
                .map((parent, index) => {
                  color = parent.color || color;
                  return (
                    <li key={parent.slug} className="flex min-w-0 items-center gap-1.5">
                      {hasPath && index > 0 && <span aria-hidden="true">→</span>}
                      <Link
                        href={`/${parent.slug}`}
                        className="min-w-0 break-words rounded px-2 py-1 font-medium text-black underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                        style={{ backgroundColor: color }}
                      >
                        <AutoLanguage>
                          {parent.label ?? parent.slug?.split("/").at(-1)?.replaceAll("-", " ")}
                        </AutoLanguage>
                      </Link>
                    </li>
                  );
                })}
            </ol>
          </nav>
        )}
      </div>
    </article>
  );
}
