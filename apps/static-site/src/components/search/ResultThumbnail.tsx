"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Drawn on a 24px grid with a 1.5px stroke, to sit quietly in the grey thumbnail box.
const icons = {
  // A page with a folded corner and lines of text.
  publication: "M14 3H6v18h12V7l-4-4Zm0 0v4h4M9 11h6M9 14.5h6M9 18h3.5",
  // Stacked cards.
  collection: "M8 4h12v12M5 7h12v13H5V7Z",
  // A framed picture.
  image: "M4 5h16v14H4V5Zm0 10 4.5-4.5L13 15m-2-2 2.5-2.5L20 17m-4.5-9h.01",
};

function iconFor(type: string): keyof typeof icons {
  if (type === "Publication") return "publication";
  if (type === "Collection") return "collection";
  return "image";
}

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
        <svg
          aria-hidden="true"
          className="w-[42%]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d={icons[iconFor(type)]} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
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
