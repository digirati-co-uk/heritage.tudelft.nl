// Add a permanent image URL against the stable slug, without a leading slash or locale.
// Both objects and exhibitions are manifests in the IIIF build. Publications use their
// shared ID across languages. Rebuild IIIF and reindex after edits. Remove a line to
// restore automatic selection. Choose a ready-to-display image, not an info.json URL.
export const thumbnailOverrides = {
  // "collections/mgm": "https://example.org/minerals.jpg",
  // "manifests/collection-wall": "https://example.org/wall.jpg",
  // "publications/delta-nap": "https://example.org/nap.jpg",
};
