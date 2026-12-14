import { getValue } from "@iiif/helpers";
import type { InternationalString } from "@iiif/presentation-3";
import type { Publication } from "contentlayer/generated";
import exhibitionCollections from "../exhibition-collections.json";
import { loadCollection, loadManifestMeta } from "../iiif";

export type RelatedLink = { href: string; title: string };

export type RelatedEditorialEntry = RelatedLink & {
  image?: string;
  description?: string;
  author?: string;
  date?: string;
};

type ExhibitionCollections = Record<string, readonly string[]>;

type ExhibitionMeta = {
  intlLabel?: InternationalString;
  intlSummary?: InternationalString;
  thumbnail?: { id?: string };
  partOfCollections?: { slug: string }[];
};

export function isExhibition(meta: ExhibitionMeta | null) {
  return !!meta?.partOfCollections?.some(({ slug }) => slug === "collections/exhibitions");
}

export function getRelatedPublications(publications: Publication[], collectionSlug: string, locale: string) {
  const relatedIds = new Set(
    publications.filter((publication) => publication.relatedCollections?.includes(collectionSlug)).map(({ id }) => id),
  );
  const related = new Map<string, Publication>();
  for (const publication of publications) {
    if (relatedIds.has(publication.id) && (!related.has(publication.id) || publication.lang === locale)) {
      related.set(publication.id, publication);
    }
  }

  return [...related.values()].map(
    ({ id, title, hero, image, description, author, date }): RelatedEditorialEntry => ({
      href: `/publications/${id}`,
      title,
      image: hero || image,
      description,
      author,
      date,
    }),
  );
}

export function getPublicationCollectionSlugs(publications: Publication[], publicationId: string) {
  return publications
    .filter(({ id }) => id === publicationId)
    .flatMap(({ relatedCollections }) => relatedCollections ?? []);
}

export function getExhibitionCollectionSlugs(id: string, relationships: ExhibitionCollections = exhibitionCollections) {
  return Object.hasOwn(relationships, id) ? (relationships[id] ?? []) : [];
}

export async function getRelatedExhibitions(
  collectionSlug: string,
  locale: string,
  relationships: ExhibitionCollections = exhibitionCollections,
): Promise<RelatedEditorialEntry[]> {
  const ids = Object.entries(relationships)
    .filter(([id, slugs]) => /^[\w-]+$/.test(id) && slugs.includes(collectionSlug))
    .map(([id]) => id);

  const entries = await Promise.all(
    ids.map(async (id): Promise<RelatedEditorialEntry | null> => {
      const meta: ExhibitionMeta | null = await loadManifestMeta(`manifests/${id}`);
      if (!isExhibition(meta)) return null;
      const language = { language: locale, fallbackLanguages: ["nl", "en"] };
      return {
        href: `/exhibitions/${id}`,
        title: getValue(meta?.intlLabel, language) || id,
        description: getValue(meta?.intlSummary, language) || undefined,
        image: meta?.thumbnail?.id,
      };
    }),
  );
  return entries.filter((entry) => entry !== null);
}

export async function getRelatedCollectionLinks(slugs: readonly string[], locale: string): Promise<RelatedLink[]> {
  const uniqueSlugs = [...new Set(slugs)].filter((slug) => /^collections\/[\w-]+$/.test(slug));
  const links = await Promise.all(
    uniqueSlugs.map(async (slug) => {
      const { collection } = await loadCollection(slug);
      if (!collection) return null;
      return {
        href: `/${slug}`,
        title: getValue(collection.label, { language: locale, fallbackLanguages: ["nl", "en"] }) || slug,
      };
    }),
  );
  return links.filter((link) => link !== null);
}
