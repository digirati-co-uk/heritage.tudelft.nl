import covers from "@/collection-covers.json";
import { IIIF_URL } from "@/iiif";
import type { Collection } from "@iiif/presentation-3";
import { getCardThumbnail } from "./card-preview";
import { Suspense, type ReactNode } from "react";
import { CollectionSplashImage, type CollectionSplashImageProps } from "./CollectionSplashImage";

const overrides: Record<string, Omit<CollectionSplashImageProps, "children">> = covers;

export function ServerCollectionSplashImage({
  slug,
  collection,
  children,
}: { slug: string; collection: Collection; children: ReactNode }) {
  const cover = overrides[slug];
  const image = getCardThumbnail(collection);
  const overview = slug === "featured";
  const className = `flex w-full flex-col justify-end bg-[#1D1F71] text-white ${overview ? "min-h-[calc(100svh-4rem)] lg:min-h-[80svh]" : image || cover ? "min-h-[48svh]" : ""}`;
  const content = (
    <div className="w-full bg-gradient-to-t from-black/75 to-transparent pt-24 pb-32">
      <div className="mx-auto w-full max-w-screen-xl px-5 lg:px-10">{children}</div>
    </div>
  );
  const fallback = (
    <div
      className={className}
      style={
        image
          ? {
              backgroundImage: `url("${image}")`,
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
              backgroundSize: "contain",
            }
          : undefined
      }
    >
      {content}
    </div>
  );
  if (!cover) return fallback;
  const manifest = cover.manifest.startsWith("manifests/")
    ? `${IIIF_URL}${cover.manifest}/manifest.json`
    : cover.manifest;
  return (
    <Suspense fallback={fallback}>
      <CollectionSplashImage {...cover} manifest={manifest} className={className}>
        {content}
      </CollectionSplashImage>
    </Suspense>
  );
}
