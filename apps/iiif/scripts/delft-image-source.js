import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { extract } from "iiif-hss";

extract(
  {
    id: "delft-image-source",
    name: "Delft image source",
    types: ["Manifest"],
    invalidate: async () => {
      return true;
    },
    collect: async (temp, api) => {
      // Sample that is not working.
      // https://dlc.services/thumbs/7/6/26266921-71ad-4692-aa85-3257b2d5d036
      // https://dlc.services/iiif-img/7/6/26266921-71ad-4692-aa85-3257b2d5d036
      // https://dlc.services/iiif-img/v3/7/6/26266921-71ad-4692-aa85-3257b2d5d036
      // /manifests/dlcs/lib-tresor/trt-784.json

      // Create a file containing the reverse mapping.
      const imageServicesRaw = join(api.build.filesDir, "meta", "image-services-raw.json");
      const imageServices = join(api.build.filesDir, "meta", "image-services.json");
      const imageServiceLinks = join(api.build.filesDir, "meta", "image-service-links.json");
      // Write to disk.
      // This will be a Record<string, string[]> where the key is the Manifest Slug and the value is an array of image service IDs.
      // Reverse the lookup so that we can connect canvases that share an image service.
      const reverseMapping = {};
      const links = [];
      for (const [manifestSlug, imageServicesItems] of Object.entries(temp)) {
        for (const ctx of imageServicesItems) {
          const canvasId = ctx.canvasId;
          let imageServiceId = ctx.id;

          if (imageServiceId.includes("/thumbs/")) {
            imageServiceId = imageServiceId.replace("/thumbs/", "/iiif-img/");
          }
          if (imageServiceId.includes("/iiif-img/v3/")) {
            imageServiceId = imageServiceId.replace("/iiif-img/v3/", "/iiif-img/");
          }

          reverseMapping[imageServiceId] = reverseMapping[imageServiceId] || [];
          reverseMapping[imageServiceId].push({
            manifest: manifestSlug,
            canvasId: canvasId,
          });

          if (reverseMapping[imageServiceId].length > 1 && !links.includes(imageServiceId)) {
            links.push(imageServiceId);
          }
        }
      }

      if (links.length) {
        const linkMapping = {};
        for (const service of links) {
          const matches = reverseMapping[service];
          for (const source of matches) {
            for (const target of matches) {
              if (source.manifest === target.manifest) continue;

              const manifestLinks = (linkMapping[source.manifest] ||= []);
              // The same photo can appear on multiple canvases in one exhibition.
              const alreadyLinked = manifestLinks.some(
                (link) =>
                  link.service === service &&
                  link.canvasId === source.canvasId &&
                  link.slug === target.manifest &&
                  link.targetCanvasId === target.canvasId,
              );
              if (alreadyLinked) continue;

              manifestLinks.push({
                slug: target.manifest,
                service,
                canvasId: source.canvasId,
                targetCanvasId: target.canvasId,
              });
            }
          }
        }

        await writeFile(imageServiceLinks, JSON.stringify(linkMapping, null, 2));
      }

      await writeFile(imageServices, JSON.stringify(reverseMapping, null, 2));
      await writeFile(imageServicesRaw, JSON.stringify(temp, null, 2));
    },
  },
  async (_, api) => {
    const foundServices = [];
    // 1. Find all image services (brute force, but it works).
    const resource = api.resource;
    if (resource?.items?.length) {
      for (const canvas of resource.items) {
        if (canvas.items?.length) {
          const firstPage = canvas.items[0];
          for (const annotation of firstPage.items) {
            const body = Array.isArray(annotation.body) ? annotation.body : [annotation.body];
            if (body.length) {
              for (const singleBody of body) {
                if (singleBody?.service) {
                  const services = Array.isArray(singleBody.service) ? singleBody.service : [singleBody.service];
                  for (const service of services) {
                    if (
                      service &&
                      (service.protocol === "http://iiif.io/api/image" ||
                        service.type === "ImageService3" ||
                        service.type === "ImageService2")
                    ) {
                      let id = service.id || service["@id"];
                      if (id) {
                        // Let's normalise the ID here.
                        if (id.includes("/thumbs/")) {
                          id = id.replace("/thumbs/", "/iiif-img/");
                        }
                        if (id.includes("/iiif-img/v3/")) {
                          id = id.replace("/iiif-img/v3/", "/iiif-img/");
                        }

                        foundServices.push({ id, canvasId: canvas.id });
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    if (foundServices.length === 0) {
      return {};
    }

    return {
      temp: foundServices,
    };
  },
);
