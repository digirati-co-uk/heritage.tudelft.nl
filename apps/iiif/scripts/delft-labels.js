import { linker } from "iiif-hss";

function hasText(label) {
  return Object.values(label || {}).some((values) =>
    values.some((value) => value.trim()),
  );
}

linker(
  {
    id: "delft-labels",
    name: "Delft labels",
    types: ["Manifest"],
    // A sidecar change can reload the Vault even when the manifest file is unchanged.
    invalidate: (_, api) => !hasText(api.resource.label),
  },
  async (resource, api) => {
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
