import { linker } from "iiif-hss";

const englishTitles = new Map([
  ["collections/centrale-erfgoedcollectie", "Central Heritage Collection"],
  ["collections/facultaire-collecties", "Faculty Collections"],
]);

function hasText(label) {
  return Object.values(label || {}).some((values) =>
    values.some((value) => value.trim()),
  );
}

linker(
  {
    id: "delft-labels",
    name: "Delft labels",
    types: ["Manifest", "Collection"],
    // A sidecar change can reload the Vault even when the manifest file is unchanged.
    invalidate: (resource, api) => englishTitles.has(resource.slug) || !hasText(api.resource.label),
  },
  async (resource, api) => {
    if (resource.type === "Collection") {
      const title = englishTitles.get(resource.slug);
      if (!title || hasText({ en: api.resource.label?.en || [] })) return { didChange: false };
      api.builder.vault.modifyEntityField(api.resource, "label", { ...api.resource.label, en: [title] });
      return { didChange: true };
    }
    if (hasText(api.resource.label)) {
      return { didChange: false };
    }

    const title = api.resource.metadata?.find(
      ({ label, value }) =>
        (label?.nl?.[0] === "Titel" ||
          label?.en?.[0] === "Title" ||
          ["Title", "Titel"].includes(label?.none?.[0])) &&
        hasText(value),
    );
    if (!title) {
      return { didChange: false };
    }

    api.builder.editManifest(resource.id, (manifest) => {
      manifest.setLabel(title.value);
    });
    return { didChange: true };
  },
);
