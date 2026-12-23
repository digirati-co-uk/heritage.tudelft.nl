import { finalizeCollection } from "iiif-hss";
import { thumbnailOverrides } from "../helpers/thumbnail-overrides.js";
import { thumbnailUrl } from "../helpers/thumbnails.js";

// Run AFTER collection-thumbnail. HSS already walks nested collections in item
// order and skips cycles. Earlier search extraction sees only authored thumbnails.
// Sync the finished cover here so browse, search and Shuffle use the same image.
finalizeCollection(
  { id: "delft-collection-thumbnails", name: "Publish collection covers to search" },
  (collection, { slug, searchRecords }) => {
    const [first, ...others] = collection.thumbnail || [];
    const override = thumbnailOverrides[slug];
    const id = override || thumbnailUrl(first?.id || first?.["@id"]);
    if (!id) return;
    const image = override ? { id, type: "Image" } : { ...first, id };
    collection.thumbnail = [image, ...others];
    const record = searchRecords?.get(slug);
    if (record) record.thumbnail = id;
  },
);
