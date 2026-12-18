"use client";

import { createPaintingAnnotationsHelper } from "@iiif/helpers";
import {
  CanvasContext,
  SimpleViewerProvider,
  type SingleImageStrategy,
  useExternalManifest,
  useImage,
  useRenderingStrategy,
  useVault,
} from "react-iiif-vault";
import { twMerge } from "tailwind-merge";
import { useMediaQuery } from "usehooks-ts";

export type CollectionSplashImageProps = {
  manifest: string;
  canvas?: string | number;
  painting?: string;
  className?: string;
  crop?: { x: number; y: number; w: number; h: number };
  cropMobile?: { x: number; y: number; w: number; h: number };
  children: React.ReactNode;
};

export function CollectionSplashImage({
  manifest: manifestId,
  canvas = 0,
  painting,
  className,
  crop: cropDesktop,
  cropMobile,
  children,
}: CollectionSplashImageProps) {
  const vault = useVault();
  const matches = useMediaQuery("(min-width: 900px)", { initializeWithValue: false });
  const { manifest, isLoaded } = useExternalManifest(manifestId);
  const crop = matches ? cropDesktop : (cropMobile ?? cropDesktop);

  if (!isLoaded || !manifest) {
    return <div className={twMerge(className, "bg-black")}>{children}</div>;
  }

  // CollectiveAccess renumbers canvases when scans are reordered. Crops belong to a specific scan.
  const { getAllPaintingAnnotations } = createPaintingAnnotationsHelper(vault);
  const canvasId = painting
    ? manifest.items?.find(({ id }) => getAllPaintingAnnotations(id).some((annotation) => annotation.id === painting))
        ?.id
    : typeof canvas === "number"
      ? manifest.items?.[canvas]?.id
      : (manifest.items?.find((item: { id: string }) => item.id === canvas)?.id ?? manifest.items?.[0]?.id);

  if (painting && !canvasId) return <div className={className}>{children}</div>;

  return (
    <SimpleViewerProvider vault={vault} manifest={manifestId}>
      {canvasId ? (
        <CanvasContext canvas={canvasId}>
          <BackgroundWrapper className={className} crop={crop}>
            {children}
          </BackgroundWrapper>
        </CanvasContext>
      ) : (
        <BackgroundWrapper className={className} crop={crop}>
          {children}
        </BackgroundWrapper>
      )}
    </SimpleViewerProvider>
  );
}

function BackgroundWrapper(props: {
  children: React.ReactNode;
  className?: string;
  crop?: { x: number; y: number; w: number; h: number };
}) {
  const [strategy] = useRenderingStrategy();
  const service = strategy.type === "images" ? (strategy as SingleImageStrategy).image?.service : undefined;
  const image = useImage(
    service,
    {
      region: props.crop,
    },
    [service, props.crop?.x, props.crop?.y, props.crop?.w, props.crop?.h],
  );
  const fallback = <div className={twMerge("bg-black", props.className)}>{props.children}</div>;

  if (strategy.type !== "images" || !image) {
    return fallback;
  }

  return (
    <div
      className={twMerge("bg-origin-content bg-cover bg-center", props.className)}
      style={{ backgroundImage: `url(${image})` }}
    >
      {props.children}
    </div>
  );
}
