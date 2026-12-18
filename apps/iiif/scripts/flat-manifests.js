// Delft-owned build step, migrated from iiif-hss.
import { rewrite } from "iiif-hss";
// Keep public collection URLs stable across CollectiveAccess exports.
const collectionSlugs = new Map([
  ["1ff41567-c05c-4207-9ea9-2033e6088e60", "centrale-erfgoedcollectie"],
  ["db6ab528-0d80-4481-8762-eb0b6f6b3754", "facultaire-collecties"],
]);

export const flatManifests = {
  id: "flat-manifests",
  name: "Flat manifests",
  types: ["Manifest", "Collection"],
  rewrite: (slug, resource) => {
    const isManifest = resource.type === "Manifest";
    const isCollection = resource.type === "Collection";
    if (isManifest) {
      const parts = slug.split("/");
      const lastPart = parts.pop();
      return `manifests/${lastPart}`;
    }
    if (isCollection) {
      const parts = slug.split("/");
      const lastPart = parts.pop();
      return `collections/${collectionSlugs.get(lastPart) ?? lastPart}`;
    }
    return slug;
  },
};

rewrite(flatManifests);
