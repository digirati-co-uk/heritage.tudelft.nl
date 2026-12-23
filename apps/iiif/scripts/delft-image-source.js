import { extract } from "iiif-hss";
import { getManifestImageServices } from "iiif-hss/library";

// DLCS uses different Image API versions and thumbnail URLs for the same service.
function normalizeImageServiceId(id) {
  return id.replace(/\/(?:iiif-img|thumbs)\/(?:v[23]\/)?/, "/iiif-img/").replace(/\/$/, "");
}

extract(
  {
    id: "delft-image-source",
    name: "Delft image source",
    types: ["Manifest"],
    invalidate: async () => true,
    collect: async (temp, api) => {
      const reverseMapping = {};
      const linkMapping = {};
      for (const [manifest, services] of Object.entries(temp)) {
        const seen = new Set();
        for (const { id, canvasId } of services) {
          const service = normalizeImageServiceId(id);
          const key = JSON.stringify([service, canvasId]);
          if (seen.has(key)) continue;
          seen.add(key);
          (reverseMapping[service] ||= []).push({ manifest, canvasId });
        }
      }

      for (const [service, matches] of Object.entries(reverseMapping)) {
        if (matches.length < 2) continue;
        for (const source of matches) {
          for (const target of matches) {
            if (source.manifest === target.manifest) continue;
            (linkMapping[source.manifest] ||= []).push({
              slug: target.manifest,
              service,
              canvasId: source.canvasId,
              targetCanvasId: target.canvasId,
            });
          }
        }
      }

      await api.build.metaFiles.saveJson("image-service-links.json", linkMapping);
      await api.build.metaFiles.saveJson("image-services.json", reverseMapping);
      await api.build.metaFiles.saveJson("image-services-raw.json", temp);
    },
  },
  async (resource) => {
    const services = getManifestImageServices(resource.vault, resource.id).map(({ id, canvasId }) => ({
      id: normalizeImageServiceId(id),
      canvasId,
    }));
    return services.length ? { temp: services } : {};
  },
);
