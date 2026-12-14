import { getRelatedExhibitions, getRelatedPublications } from "@/helpers/collection-relationships";
import { Link } from "@/i18n/navigation";
import { loadCollection } from "@/iiif";
import { getValue } from "@iiif/helpers";
import type { Collection } from "@iiif/presentation-3";
import { allPublications } from "contentlayer/generated";
import { getLocale, getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { CardGrid } from "../iiif/CardGrid";
import { CollectionCard } from "../iiif/CollectionCard";
import { CollectionListingBox } from "../iiif/CollectionListingBox";
import { CollectionMetadata } from "../iiif/CollectionMetadata";
import { FeaturedCollectionCardList } from "../iiif/FeaturedCollectionCardList";
import { ManifestCardGrid } from "../iiif/ManifestCardGrid";
import { ReadMore } from "../iiif/ReadMore";
import { RelatedEditorialCard } from "../iiif/RelatedEditorialCard";
import { RelatedLinks } from "../iiif/RelatedLinks";
import { SharingAndViewingLinks } from "../iiif/SharingAndViewingLinks";
import { getCardThumbnail, getCollectionCardHref, isShortDescription } from "../iiif/card-preview";
import { AutoLanguage } from "./AutoLanguage";

export async function CollectionPage2(props: { collection: Collection; slug: string; hasCover: boolean }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const { collection } = props;
  const summary = collection.summary ?? collection.metadata?.find(isShortDescription)?.value;
  const items = collection.items ?? [];
  const empty = items.length === 0;
  const thumbnail = empty && !props.hasCover ? getCardThumbnail(collection) : undefined;
  const description = empty
    ? collection.metadata?.find(({ label }) => label.en?.includes("Description") || label.nl?.includes("Beschrijving"))
    : undefined;
  const manifests = items.filter((item) => item.type === "Manifest");
  const Heading = props.hasCover ? "h2" : "h1";
  const cards = items.filter((item) => item.type === "Collection");
  // Deeper IIIF pages contain references. Only fetch branches with subcollections,
  // avoiding a request for every cabinet and its complete list of objects.
  const site = cards.some((item) => !item.items) ? (await loadCollection("collections/site")).collection : null;
  const parents = new Set(
    site?.items.filter((item) => item.type === "Collection").map((item) => item.partOf?.at(-1)?.["hss:slug"]),
  );
  const collections = await Promise.all(
    cards.map(async (item) => {
      const slug = item["hss:slug"];
      const full = !item.items && slug && parents.has(slug) ? (await loadCollection(slug)).collection : null;
      return {
        item: full ?? item,
        anchor: slug?.replace(/^collections\//, "") || item.id,
        children: (full?.items ?? item.items ?? []).filter((child) => child.type === "Collection"),
      };
    }),
  );
  const nestedCount = collections.filter(({ children }) => children.length > 0).length;
  const showContents = nestedCount > 1;
  const showNestedSections = showContents || (nestedCount === 1 && collections.length === 1);
  const color = collection.background || collection.partOf?.find((parent) => parent.background)?.background;

  const relatedContent = [
    {
      id: "related-publications",
      heading: t("Related publications"),
      entries: getRelatedPublications(allPublications, props.slug, locale),
    },
    {
      id: "related-exhibitions",
      heading: t("Related exhibitions"),
      entries: await getRelatedExhibitions(props.slug, locale),
    },
  ].filter(({ entries }) => entries.length > 0);

  return (
    <div className="min-w-0" style={color ? ({ "--card-color": color } as CSSProperties) : undefined}>
      <div className="mb-8 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="min-w-0">
          <Heading
            className={
              props.hasCover ? "mb-6 break-words text-3xl font-bold" : "mb-6 break-words text-4xl font-bold lg:text-5xl"
            }
          >
            <AutoLanguage>{collection.label}</AutoLanguage>
          </Heading>
          {thumbnail && <img src={thumbnail} alt="" className="cut-corners mb-6 max-h-[50svh] max-w-full" />}
          {summary ? (
            <ReadMore
              className="with-link space-y-4 break-words text-xl"
              html
              first
              previewSize={2}
              lines
              label={t("Read more")}
              closeLabel={t("Show less")}
            >
              {summary}
            </ReadMore>
          ) : null}
          {description && (
            <div className="with-link mt-6 space-y-4 break-words text-xl">
              <AutoLanguage lines html>
                {description.value}
              </AutoLanguage>
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {showContents ? (
            <CollectionListingBox
              heading={t("In collection", { collection: getValue(collection.label, { language: locale }) })}
              entries={collections.map(({ item, anchor }) => ({ id: anchor, label: item.label }))}
            />
          ) : null}
          <RelatedLinks heading={t("Related")} links={relatedContent.flatMap(({ entries }) => entries)} />
          <CollectionMetadata
            metadata={collection.metadata?.filter((entry) => entry !== description && !isShortDescription(entry))}
            className="cut-corners bg-[var(--card-color)] p-6 text-black"
          />
          <SharingAndViewingLinks
            useBackgroundColor
            sharingOptionsOpen={false}
            resource={{ id: collection.id, type: "collection" }}
            content={{
              sharingViewers: t("Sharing"),
              showMore: t("Show more"),
              showLess: t("Show less"),
              currentPage: t("Permalink"),
              copiedMessage: t("Copied"),
              iiifLabel: t("IIIF Collection"),
            }}
          />
        </div>
      </div>

      {relatedContent.map(({ id, heading, entries }) => (
        <section key={id} aria-labelledby={id} className="my-12">
          <h2 id={id} className="mb-5 text-3xl font-medium">
            {heading}
          </h2>
          <CardGrid>
            {entries.map((entry) => (
              <RelatedEditorialCard key={entry.href} entry={entry} locale={locale} />
            ))}
          </CardGrid>
        </section>
      ))}

      {collections.length > 0 ? (
        <div className="my-12 lg:my-20">
          {nestedCount === 0 ? (
            <FeaturedCollectionCardList collections={collections.map(({ item }) => item)} />
          ) : (
            <CardGrid className={showNestedSections ? "auto-rows-auto" : undefined}>
              {collections.map(({ item, anchor, children }) =>
                showNestedSections && children.length > 0 ? (
                  <section key={item.id} id={anchor} className="col-span-full my-6 scroll-mt-24">
                    <h2 className="mb-4 break-words text-3xl">
                      <Link className="hover:underline" href={getCollectionCardHref(item)}>
                        <AutoLanguage>{item.label}</AutoLanguage>
                      </Link>
                    </h2>
                    {item.summary && (
                      <ReadMore
                        first
                        lines
                        html
                        className="max-w-3xl space-y-4 break-words text-xl"
                        label={t("Read more")}
                        closeLabel={t("Show less")}
                      >
                        {item.summary}
                      </ReadMore>
                    )}
                    <FeaturedCollectionCardList
                      collections={children}
                      background={item.background}
                      footer={
                        <Link
                          href={getCollectionCardHref(item)}
                          className="text-xl font-bold underline underline-offset-4"
                        >
                          {t("View all collections", { count: children.length })}
                        </Link>
                      }
                    />
                  </section>
                ) : (
                  <CollectionCard
                    key={item.id}
                    id={anchor}
                    collection={item}
                    horizontal={showNestedSections && collections.length - nestedCount === 1}
                  />
                ),
              )}
            </CardGrid>
          )}
        </div>
      ) : null}

      {manifests.length > 0 ? (
        <section aria-labelledby="collection-objects" className="my-12 lg:my-20">
          <h2 id="collection-objects" className="sr-only">
            {t("Objects")}
          </h2>
          <ManifestCardGrid key={collection.id} manifests={manifests} />
        </section>
      ) : null}
    </div>
  );
}
