import { PortableSearch } from "@/components/search/PortableSearch";
import { ServerCollectionSplashImage } from "@/components/iiif/CollectionSplashImage.server";
import { AutoLanguage } from "@/components/pages/AutoLanguage";
import { Page } from "@/components/Page";
import { CollectionPage2 } from "@/components/pages/CollectionPage2";
import { baseURL, getDefaultMetaMdx, makeTitle } from "@/helpers/metadata";
import { loadCollection, loadSearchCollections } from "@/iiif";
import { getValue } from "@iiif/helpers";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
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
  const url = `/collections/${collectionId}`;
  return {
    metadataBase: new URL(baseURL),
    description: description,
    title: title,
    openGraph: {
      locale: locale,
      siteName: defaultMeta.title,
      title: title,
      type: "website",
      url: url,
      images: collection?.thumbnail?.[0]?.id
        ? [collection.thumbnail[0].id]
        : [
            {
              url: defaultMeta.image ?? "",
              width: defaultMeta.imageWidth,
              height: defaultMeta.imageHeight,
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
  const [{ collection: collectionData }, featured] = await Promise.all([
    loadCollection(slug),
    loadSearchCollections(),
  ]);

  if (!collectionData) notFound();

  const colour = collectionData.background || (collectionData.partOf || []).find((c) => c.background)?.background;

  return (
    <>
      <ServerCollectionSplashImage slug={slug} collection={collectionData}>
        <h1 className="max-w-4xl break-words text-4xl font-bold lg:text-6xl">
          <AutoLanguage>{collectionData.label}</AutoLanguage>
        </h1>
      </ServerCollectionSplashImage>
      <div className="w-full max-w-screen-xl -mt-24 mb-12 px-5 lg:px-10">
        <PortableSearch featured={featured} collection={collectionData} slug={slug} />
      </div>
      <Page breadcrumbs={collectionData.partOf} current={collectionData.label} background={colour}>
        <CollectionPage2 collection={collectionData} slug={slug} />
      </Page>
    </>
  );
}
