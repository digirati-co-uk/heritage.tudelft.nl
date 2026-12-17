"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { ThumbnailIcon, iconFor } from "../ThumbnailIcon";

/**
 * A search result's thumbnail. The image fades in once it has loaded (cached images appear at once), and results
 * without one, or whose image fails, show an icon for their type instead of an empty box.
 */
export function ResultThumbnail({ src, type }: { src?: string; type: string }) {
  const [state, setState] = useState<"loading" | "loaded" | "failed">(src ? "loading" : "failed");
  const image = useRef<HTMLImageElement>(null);

  useLayoutEffect(() => {
    // An image already in the cache can finish before React listens for its load event.
    const element = image.current;
    if (element?.complete) setState(element.naturalWidth ? "loaded" : "failed");
  }, []);

  if (state === "failed")
    return (
      <span
        data-thumbnail-fallback={iconFor(type)}
        className="flex size-full items-center justify-center text-black/40"
      >
        <ThumbnailIcon type={type} className="w-[42%]" />
      </span>
    );

  return (
    <img
      ref={image}
      src={src}
      data-loaded={state === "loaded" || undefined}
      className={`size-full object-cover transition-opacity duration-500 ease-out motion-reduce:transition-none ${state === "loaded" ? "opacity-100" : "opacity-0"}`}
      onLoad={() => setState("loaded")}
      onError={() => setState("failed")}
      loading="lazy"
      alt=""
    />
  );
}
