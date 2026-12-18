"use client";

import { cache } from "react";
export { IIIF_URL } from "./iiif";
import { IIIF_URL } from "./iiif";

export const getImageServiceLinks = cache(
  async (): Promise<{
    [slug: string]: [
      {
        slug: string;
        service: string;
        canvasId: string;
        targetCanvasId: string;
      },
    ];
  }> => {
    try {
      const r = await fetch(`${IIIF_URL}meta/image-service-links.json`);
      if (!r.ok) return {};
      return await r.json();
    } catch {
      return {};
    }
  },
);
