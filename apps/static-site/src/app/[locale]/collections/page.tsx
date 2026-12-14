import { Page } from "@/components/Page";
import { ServerCollectionSplashImage } from "@/components/iiif/CollectionSplashImage.server";
import { FeaturedCollectionCardList } from "@/components/iiif/FeaturedCollectionCardList";
import { AutoLanguage } from "@/components/pages/AutoLanguage";
import { getDefaultMetaMdx, makeTitle } from "@/helpers/metadata";
import { getValue } from "@iiif/helpers";
import { ReadMore } from "@/components/iiif/ReadMore";
import { PortableSearch } from "@/components/search/PortableSearch";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { loadCollection, loadSearchCollections } from "@/iiif";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

export async function generateMetadata({
  params: paramsPromise,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const params = await paramsPromise;
  const { locale } = params;
  const { collection } = await loadCollection("featured");
  const defaults = getDefaultMetaMdx({ params: { locale } });
  return {
    title: makeTitle([getValue(collection?.label, { language: locale }), defaults.title]),
    description: getValue(collection?.summary, { language: locale }) || defaults.description,
  };
}

export default async function Collections(props: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await props.params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const [{ collection: collectionData }, featured] = await Promise.all([
    loadCollection("featured"),
    loadSearchCollections(),
  ]);

  if (!collectionData) notFound();

  return (
    <div className="p-0 w-full flex flex-col items-center">
      <ServerCollectionSplashImage slug="featured" collection={collectionData}>
        <h1 className="mb-5 text-4xl font-bold lg:text-6xl">
          <AutoLanguage>{collectionData.label}</AutoLanguage>
        </h1>
        {collectionData.summary && (
          <p className="max-w-3xl text-xl font-medium leading-tight lg:text-3xl">
            <AutoLanguage>{collectionData.summary}</AutoLanguage>
          </p>
        )}
      </ServerCollectionSplashImage>
      <div className="w-full max-w-screen-xl -mt-24 px-5 lg:px-10">
        <PortableSearch featured={featured} />
      </div>
      <Page>
        {collectionData.items.map((featuredCollection) =>
          featuredCollection.type !== "Collection" ? null : (
            <section
              key={featuredCollection.id}
              className="my-16 scroll-mt-6"
              id={featuredCollection["hss:slug"].replace(/collections\//g, "")}
            >
              <h2 className="mb-6 text-4xl">
                <Link className="hover:underline" href={`/${featuredCollection["hss:slug"]}`}>
                  <AutoLanguage>{featuredCollection.label}</AutoLanguage>
                </Link>
              </h2>
              {featuredCollection.summary && (
                <ReadMore
                  first
                  lines
                  html
                  className="my-2 max-w-3xl text-xl"
                  label={t("Read more")}
                  closeLabel={t("Show less")}
                >
                  {featuredCollection.summary}
                </ReadMore>
              )}
              <FeaturedCollectionCardList
                collections={(featuredCollection.items ?? []).filter((item) => item.type === "Collection")}
                background={featuredCollection.background}
                footer={
                  <Link
                    href={`/${featuredCollection["hss:slug"]}`}
                    className="text-xl font-bold underline underline-offset-4"
                  >
                    {featuredCollection.items?.every((item) => item.type === "Collection")
                      ? t("View all collections", { count: featuredCollection.items.length })
                      : t("View collection")}
                  </Link>
                }
              />
            </section>
          ),
        )}
      </Page>
    </div>
  );
}
