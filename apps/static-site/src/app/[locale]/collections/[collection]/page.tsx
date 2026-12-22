import { Page } from "@/components/Page";
import { ServerCollectionSplashImage, getCollectionCover } from "@/components/iiif/CollectionSplashImage.server";
import { CollectionPage2 } from "@/components/pages/CollectionPage2";
import { SearchAction } from "@/components/search/SearchAction";
import { SearchScope } from "@/components/search/SearchProvider";
import { baseURL, getDefaultMetaMdx, makeTitle } from "@/helpers/metadata";
import { loadCollection } from "@/iiif";
import { getFixedSizesFromService, getValue } from "@iiif/helpers";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ collection: string; locale: string }>;
}): Promise<Metadata> {
  const { collection: collectionId, locale } = await params;
  const slug = `collections/${collectionId}`;
  const { collection } = await loadCollection(slug);
  const defaultMeta = getDefaultMetaMdx({ params: { locale } });
  const collTitle = getValue(collection?.label, {
    language: locale,
    fallbackLanguages: ["nl", "en"],
  });
  const description =
    getValue(collection?.summary, {
      language: locale,
      fallbackLanguages: ["nl", "en"],
    }) ?? defaultMeta.description;
  const title = makeTitle([collTitle, defaultMeta.title]);
  const thumbnail = collection?.thumbnail?.find(({ id }) => id);
  const thumbnailWidth = thumbnail && "width" in thumbnail ? thumbnail.width : undefined;
  const thumbnailHeight = thumbnail && "height" in thumbnail ? thumbnail.height : undefined;
  const services = thumbnail && "service" in thumbnail ? thumbnail.service : undefined;
  const previewSize = services
    ?.flatMap(getFixedSizesFromService)
    .filter(
      ({ id, width, height }) => id && width > (thumbnailWidth ?? 0) && width <= 1200 && height > 0 && height <= 1200,
    )
    .sort((a, b) => b.width - a.width)[0];

  return {
    metadataBase: new URL(baseURL),
    description: description,
    title: title,
    openGraph: {
      locale: locale,
      siteName: defaultMeta.title,
      title: title,
      type: "website",
      url: `/${locale}/${slug}`,
      images: [
        {
          url: previewSize
            ? `${previewSize.id}/full/${previewSize.width},${previewSize.height}/0/default.jpg`
            : (thumbnail?.id ?? defaultMeta.image ?? ""),
          width: previewSize?.width ?? (thumbnail ? thumbnailWidth : defaultMeta.imageWidth),
          height: previewSize?.height ?? (thumbnail ? thumbnailHeight : defaultMeta.imageHeight),
        },
      ],
    },
  };
}

export default async function Collection({
  params,
}: {
  params: Promise<{ collection: string; locale: string }>;
}) {
  const { collection, locale } = await params;
  setRequestLocale(locale);
  const slug = `collections/${collection}`;
  const [{ collection: collectionData }, t] = await Promise.all([loadCollection(slug), getTranslations()]);

  if (!collectionData) notFound();

  const colour = collectionData.background || (collectionData.partOf || []).find((c) => c.background)?.background;

  const hasCover = !!getCollectionCover(slug);
  // An empty collection would narrow the search to its own record, and illustrations are left out of the index.
  const searchable = Boolean(collectionData.items?.length) && slug !== "collections/illustrations";
  const searchLabel = searchable ? t("Search this collection") : undefined;
  return (
    <>
      {searchable && <SearchScope collection={slug} />}
      {hasCover && <ServerCollectionSplashImage slug={slug} collection={collectionData} />}
      {hasCover && (
        <div className="-mt-24 mb-12 min-h-12 w-full max-w-screen-xl px-5 lg:px-10">
          {searchLabel && <SearchAction onImage>{searchLabel}</SearchAction>}
        </div>
      )}
      <Page
        breadcrumbs={hasCover ? undefined : collectionData.partOf}
        current={collectionData.label}
        background={colour}
      >
        <CollectionPage2
          collection={collectionData}
          slug={slug}
          hasCover={hasCover}
          searchLabel={hasCover ? undefined : searchLabel}
        />
      </Page>
    </>
  );
}
