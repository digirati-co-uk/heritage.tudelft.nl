import { Link } from "@/i18n/navigation";
import type { Collection } from "@iiif/presentation-3";
import { allPublications, type Publication } from "contentlayer/generated";
import { getLocale, getTranslations } from "next-intl/server";
import { Box } from "../blocks/Box";
import { CollectionCard } from "../iiif/CollectionCard";
import { CollectionListingBox } from "../iiif/CollectionListingBox";
import { CollectionMetadata } from "../iiif/CollectionMetadata";
import { FeaturedCollectionCardList } from "../iiif/FeaturedCollectionCardList";
import { ManifestCardGrid } from "../iiif/ManifestCardGrid";
import { ReadMore } from "../iiif/ReadMore";
import { SharingAndViewingLinks } from "../iiif/SharingAndViewingLinks";
import { AutoLanguage } from "./AutoLanguage";

export async function CollectionPage2(props: { collection: Collection; meta: any; slug: string }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const { collection } = props;

  const featuredCollections: Collection[] = [];
  const otherCollections: Collection["items"] = [];
  const manifests: Collection["items"] = [];
  for (const item of collection.items) {
    if (item.type === "Manifest") {
      manifests.push(item);
    } else if (item.type === "Collection") {
      const isDeltaArchiveTile = props.slug === "collections/tresor" && item["hss:slug"] === "collections/delta-archief";
      if (!isDeltaArchiveTile && item.items?.length && item.items.every((child) => child.type === "Collection")) {
        featuredCollections.push(item as Collection);
      } else {
        otherCollections.push(item);
      }
    }
  }

  // An association applies to the article, whose translated versions share the same ID.
  const relatedIds = new Set(allPublications
    .filter((publication) => publication.relatedCollections?.includes(props.slug))
    .map(({ id }) => id));
  const relatedPublications = new Map<string, Publication>();
  for (const publication of allPublications) {
    if (relatedIds.has(publication.id) && (!relatedPublications.has(publication.id) || publication.lang === locale)) {
      relatedPublications.set(publication.id, publication);
    }
  }

  return (
    <div>
      <div className="md:flex md:flex-row mb-8 gap-6">
        <div className="flex-1">
          <h1 className="text-5xl mb-8">
            <AutoLanguage>{collection.label}</AutoLanguage>
          </h1>
          {collection.summary ? (
            <div className="text-xl">
              <ReadMore className="mb-4 text-xl" html first lines label={t("Read more")} closeLabel={t("Show less")}>
                {collection.summary}
              </ReadMore>
            </div>
          ) : null}
        </div>
        <div className="w-full max-w-sm">
          <CollectionListingBox collection={collection} />
          {collection.metadata?.length ? (
            <div className="cut-corners mt-4 block w-full bg-black p-6 text-white">
              <CollectionMetadata metadata={collection.metadata} />
            </div>
          ) : null}
          <SharingAndViewingLinks
            useBackgroundColor
            sharingOptionsOpen={false}
            resource={{
              id: props.collection.id,
              type: "collection",
            }}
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

      {relatedPublications.size > 0 && (
        <section aria-labelledby="related-publications" className="my-12">
          <h2 id="related-publications" className="mb-5 text-3xl font-medium">{t("Related publications")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from(relatedPublications.values(), (publication) => (
              <Box
                key={publication.id}
                title={publication.title}
                subtitle={publication.author}
                link={`/publications/${publication.id}`}
                backgroundImage={publication.image}
                type={t("Publication")}
                dark
              />
            ))}
          </div>
        </section>
      )}

      {featuredCollections.length > 0 && (
        <div className="clear-both my-24">
          {featuredCollections.map((c) => (
            <div key={c.id} id={c["hss:slug"]?.replace(/collections\//g, "")}>
              <Link className="block text-3xl mb-4 hover:underline" href={`/${c["hss:slug"]}`}>
                <AutoLanguage>{c.label}</AutoLanguage>
              </Link>

              <p className="text-xl mb-4">
                <AutoLanguage html>{c.summary}</AutoLanguage>
              </p>
              <FeaturedCollectionCardList collections={c.items.filter((t) => t.type === "Collection")} />
              <div className="text-right clear-both mt-2">
                <Link href={`/${c["hss:slug"]}`} className="text-xl font-bold underline underline-offset-4">
                  {t("View all collections", { count: c.items.length })}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {(otherCollections.length > 0 || manifests.length > 0) && (
        <ManifestCardGrid key={collection.id} manifests={manifests}>
          {otherCollections.map((item) => (
            <CollectionCard
              key={item.id}
              id={item["hss:slug"]?.replace(/collections\//g, "")}
              collection={item}
            />
          ))}
        </ManifestCardGrid>
      )}
    </div>
  );
}
