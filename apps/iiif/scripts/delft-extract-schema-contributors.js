import { extract } from "iiif-hss";

extract(
  {
    id: "delft-extract-schema-contributors",
    name: "Extract contributor names from schema",
    types: ["Manifest"],
    invalidate: async () => true,
  },
  async (_, { resourceFiles }) => {
    const schema = await resourceFiles.loadJson("schema.json");
    const names = new Set();

    for (const property of ["creator", "contributor"]) {
      for (const entry of [schema?.[property]].flat()) {
        const entity = entry?.[property] ?? entry;
        const name = typeof entity?.name === "string" ? entity.name.trim() : "";
        if (name) names.add(name);
      }
    }

    return {
      clearCachedIndices: ["contributor"],
      indices: names.size ? { contributor: [...names] } : undefined,
    };
  },
);
