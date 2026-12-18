import { createThumbnailHelper } from "@iiif/helpers";
import { extract } from "iiif-hss";
import { getManifestImageServices } from "iiif-hss/library";
import { thumbnailOverrides } from "../helpers/thumbnail-overrides.js";
import { paintingCover, thumbnailUrl } from "../helpers/thumbnails.js";

// Include editorial changes in the cache key, so adding or removing an override
// works on incremental builds too. Bump the version when changing selection rules.
function cacheKey(resource, config) {
  return JSON.stringify([2, thumbnailOverrides[resource.slug], config.width, config.height, config.dereference]);
}

extract(
  {
    id: "extract-thumbnail-local",
    name: "Extract thumbnail",
    types: ["Manifest"],
    invalidate: async (resource, api, config) =>
      (await api.caches.value).extractThumbnail !== cacheKey(resource, config),
  },
  async (resource, api, config) => {
    const caches = { extractThumbnail: cacheKey(resource, config) };
    const override = thumbnailOverrides[resource.slug];
    if (override) return { meta: { thumbnail: { id: override, type: "Image" } }, caches };

    const helper = createThumbnailHelper(resource.vault);
    // Keep the small-size retry for manifests with a limited set of advertised sizes.
    const width = config.width || 256;
    for (const size of [{ width, height: config.height || width }, { width: 256, height: 256 }]) {
      const { best } = await helper.getBestThumbnailAtSize(api.resource, size, config.dereference || false) || {};
      if (best?.id) return { meta: { thumbnail: { ...best, id: thumbnailUrl(best.id) } }, caches };
    }

    const id = paintingCover(getManifestImageServices(resource.vault, resource.id));
    return id ? { meta: { thumbnail: { id, type: "Image" } }, caches } : { caches };
  },
);
