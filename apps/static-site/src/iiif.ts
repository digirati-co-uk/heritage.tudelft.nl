import type { Collection } from "@iiif/presentation-3";
import { cache } from "react";

export let IIIF_URL = process.env["IIIF_URL"] || process.env["NEXT_PUBLIC_IIIF_URL"] || "http://localhost:7111/";

if (!IIIF_URL.endsWith("/")) {
  IIIF_URL += "/";
}

const fetchOptions: RequestInit = {
  cache: process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_LIVE_IIIF_PREVIEW !== "1"
    ? "default"
    : "no-store",
};

export function relativeIIIFUrl(remoteOrLocal: string) {
  if (remoteOrLocal.startsWith(IIIF_URL)) {
    return remoteOrLocal.slice(IIIF_URL.length - 1);
  }
  return remoteOrLocal;
}

// Local HSS starts listening before it publishes the first menu. Wait only
// for these startup 404s. Other missing collections must still return promptly.
const pendingMenu = new Set(["featured", "collections/site"]);

async function fetchCollection(slug: string) {
  const url = `${IIIF_URL}${slug}/collection.json`;
  if (process.env.NODE_ENV !== "development" || IIIF_URL !== "http://localhost:7111/" || !pendingMenu.has(slug)) {
    return fetch(url, fetchOptions);
  }

  const signal = AbortSignal.timeout(15_000);
  try {
    while (!signal.aborted) {
      // Supplying the signal also opts out of Next's per-render fetch memoization.
      const response = await fetch(url, { ...fetchOptions, signal });
      if (response.status !== 404) return response;
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  } finally {
    pendingMenu.delete(slug);
  }
  return null;
}

export const loadCollection = cache(async function loadCollection(slug: string) {
  try {
    const response = await fetchCollection(slug);
    if (!response?.ok) return { collection: null, meta: null };
    return { collection: (await response.json()) as Collection, meta: {} };
  } catch {
    return { collection: null, meta: null };
  }
});

export async function loadCollectionMeta(slug: string) {
  try {
    const resp = await fetch(`${IIIF_URL}${slug}/meta.json`, fetchOptions);
    if (resp.ok) {
      return await resp.json();
    }
    return null;
  } catch {
    return null;
  }
}

export const loadMeta = cache(async function loadMeta(name: string) {
  try {
    const r = await fetch(`${IIIF_URL}meta/${name}`, fetchOptions);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
});

export async function loadManifest(slug: string) {
  try {
    const manifestReq = fetch(`${IIIF_URL}${slug}/manifest.json`, fetchOptions);
    const metaReq = fetch(`${IIIF_URL}${slug}/meta.json`, fetchOptions);

    return await Promise.all([manifestReq, metaReq]).then(async ([manifest, meta]) => {
      if (!manifest.ok) return { manifest: null, meta: null };
      return {
        manifest: await manifest.json(),
        meta: meta.ok ? await meta.json() : {},
      };
    });
  } catch (error) {
    return { manifest: null, meta: null };
  }
}

export async function loadManifestMeta(slug: string) {
  try {
    const resp = await fetch(`${IIIF_URL}${slug}/meta.json`, fetchOptions);
    if (resp.ok) {
      return await resp.json();
    }
    return null;
  } catch {
    return null;
  }
}

export const getRelatedObjects = cache(async () => {
  try {
    const r = await fetch(`${IIIF_URL}meta/related-objects.json`, fetchOptions);
    if (!r.ok) return {};
    return await r.json();
  } catch {
    return {};
  }
});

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
      const r = await fetch(`${IIIF_URL}meta/image-service-links.json`, fetchOptions);
      if (!r.ok) return {};
      return await r.json();
    } catch {
      return {};
    }
  },
);

// Featured embeds only the first two levels. Site snippets carry the complete
// breadcrumb trail, so deeper filters need no per-collection network requests.
export const loadSearchCollections = cache(async function loadSearchCollections(
  featuredOnly = false,
): Promise<Collection | null> {
  const [{ collection: featured }, { collection: site }] = await Promise.all([
    loadCollection("featured"),
    loadCollection("collections/site"),
  ]);
  if (!featured) return null;

  const children = new Map<string, Collection["items"]>();
  for (const item of site?.items ?? []) {
    if (item.type !== "Collection") continue;
    const parent = item.partOf?.at(-1)?.["hss:slug"];
    if (!parent) continue;
    const group = children.get(parent) ?? [];
    group.push(item);
    children.set(parent, group);
  }

  function branch(item: Collection["items"][number], ancestors: string[]): Collection {
    const slug = item["hss:slug"];
    const nested = item.type === "Collection" && item.items?.length ? item.items : (children.get(slug) ?? []);
    return {
      id: item.id,
      type: "Collection",
      label: item.label,
      "hss:slug": slug,
      background: item.background,
      items: nested
        .filter((child) => child.type === "Collection" && !ancestors.includes(child["hss:slug"]))
        .map((child) => branch(child, [...ancestors, slug])),
    };
  }
  const tree = branch(featured, []);
  if (!featuredOnly) {
    // Not every indexed collection has an editorial position in the menu.
    const sections = new Set(tree.items.map((section) => section["hss:slug"]));
    for (const item of site?.items ?? []) {
      const slug = item["hss:slug"];
      if (item.type !== "Collection" || !slug || sections.has(slug) || slug === "collections/illustrations") continue;
      if (!item.partOf?.length) tree.items.push(branch(item, []));
    }
  }
  return tree;
});
