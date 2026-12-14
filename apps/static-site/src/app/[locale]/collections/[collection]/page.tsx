import { Page } from "@/components/Page";
import { CollectionPage } from "@/components/pages/CollectionPage";
import { baseURL, getDefaultMetaMdx, makeTitle } from "@/helpers/metadata";
import { loadCollection } from "@/iiif";
import { getFixedSizesFromService, getValue } from "@iiif/helpers";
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
  const thumbnail = collection?.thumbnail?.find(({ id }) => id);
  const thumbnailWidth = thumbnail && "width" in thumbnail ? thumbnail.width : undefined;
  const thumbnailHeight = thumbnail && "height" in thumbnail ? thumbnail.height : undefined;
  const services = thumbnail && "service" in thumbnail ? thumbnail.service : undefined;
  const previewSize = services
    ?.flatMap(getFixedSizesFromService)
    .filter(
      ({ id, width, height }) =>
        id && width > (thumbnailWidth ?? 0) && width <= 1200 && height > 0 && height <= 1200,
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
  const { collection: collectionData, meta } = await loadCollection(slug);

  if (!collectionData) notFound();

  return (
    <Page>
      <CollectionPage collection={collectionData as any} meta={meta as any} slug={slug} />
    </Page>
  );
}

// // Which collections should be generated at build time?
// This doesn't work locally unless you have the test server loaded. Leaving this off for now.
// export function getStaticPaths() {
//   const collections = Object.entries(siteMap)
//     .filter(([slug, obj]) => obj.type === "Collection")
//     .map(([slug, obj]) => {
//       return {
//         params: {
//           slug: slug.replace("collections/", ""),
//         },
//       };
//     });

//   const paths = [];
//   for (const collection of collections) {
//     paths.push({
//       params: {
//         collection: collection.params.slug,
//         locale: "en",
//       },
//     });
//     paths.push({
//       params: {
//         collection: collection.params.slug,
//         locale: "nl",
//       },
//     });
//   }

//   return {
//     paths,
//     fallback: true,
//   };
// }
