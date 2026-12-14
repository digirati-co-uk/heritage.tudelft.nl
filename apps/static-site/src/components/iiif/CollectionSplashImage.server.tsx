import covers from "@/collection-covers.json";
import { IIIF_URL } from "@/iiif";
import type { Collection } from "@iiif/presentation-3";
import { Suspense } from "react";
import { AutoLanguage } from "../pages/AutoLanguage";
import { CollectionBreadcrumbs } from "./CollectionBreadcrumbs";
import { CollectionSplashImage, type CollectionSplashImageProps } from "./CollectionSplashImage";
import { isShortDescription, stripCardMarkup } from "./card-preview";

const coversBySlug: Record<string, Omit<CollectionSplashImageProps, "children">> = covers;

export function getCollectionCover(slug: string) {
  return Object.hasOwn(coversBySlug, slug) ? coversBySlug[slug] : undefined;
}

export function ServerCollectionSplashImage({ slug, collection }: { slug: string; collection: Collection }) {
  const cover = getCollectionCover(slug);
  if (!cover) return null;

  const manifest = cover.manifest.startsWith("manifests/")
    ? `${IIIF_URL}${cover.manifest}/manifest.json`
    : cover.manifest;
  const summary = collection.metadata?.find(isShortDescription)?.value ?? collection.summary;
  const className =
    "flex w-full min-h-[calc(100svh-4rem)] lg:min-h-[80svh] flex-col justify-end bg-[#1D1F71] text-white";
  const content = (
    <>
      {slug !== "featured" && (
        <div className="mb-auto w-full bg-gradient-to-b from-black/70 to-transparent pb-12">
          <CollectionBreadcrumbs className="mx-auto" partOf={collection.partOf} current={collection.label} />
        </div>
      )}
      <div className="w-full bg-gradient-to-t from-black/75 to-transparent pt-24 pb-32">
        <div className="mx-auto w-full max-w-screen-xl px-5 lg:px-10">
          <h1 className="mb-5 max-w-4xl break-words text-4xl font-bold lg:text-6xl">
            <AutoLanguage>{collection.label}</AutoLanguage>
          </h1>
          {summary && (
            <p className="max-w-3xl text-xl font-medium leading-tight lg:text-3xl">
              <AutoLanguage first mapString={(text) => stripCardMarkup(text.split(/<\/p>|\n\s*\n/i)[0] ?? "")}>
                {summary}
              </AutoLanguage>
            </p>
          )}
        </div>
      </div>
    </>
  );
  return (
    <Suspense fallback={<div className={className}>{content}</div>}>
      <CollectionSplashImage {...cover} manifest={manifest} className={className}>
        {content}
      </CollectionSplashImage>
    </Suspense>
  );
}
