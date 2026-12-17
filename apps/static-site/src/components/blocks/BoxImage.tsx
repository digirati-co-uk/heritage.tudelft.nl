"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * A Box background that stays hidden until it is fully loaded and decoded, then fades in, so a progressive JPEG never
 * paints in bands. An image the browser already holds is shown at once, without a fade.
 */
export function BoxImage({ className, onError, src }: { className: string; onError?: () => void; src: string }) {
  const image = useRef<HTMLImageElement>(null);
  const [shownSrc, setShownSrc] = useState<string>();

  useLayoutEffect(() => {
    // A cached image can finish before React listens for its events; settle it before the first paint.
    const element = image.current;
    if (!element?.complete) return;
    if (element.naturalWidth) setShownSrc(src);
    else onError?.();
  }, [src, onError]);

  return (
    <img
      ref={image}
      alt=""
      className={`${className} ${shownSrc === src ? "opacity-100" : "opacity-0"}`}
      data-loaded={shownSrc === src || undefined}
      decoding="async"
      src={src}
      onError={onError}
      onLoad={(event) => {
        const element = event.currentTarget;
        element
          .decode()
          .catch(() => {})
          .then(() => {
            if (element.isConnected && element.getAttribute("src") === src) setShownSrc(src);
          });
      }}
    />
  );
}
