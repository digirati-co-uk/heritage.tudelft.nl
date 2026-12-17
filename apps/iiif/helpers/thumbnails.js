// DLCS pre-generates these bounding boxes. Use the largest for stored covers so
// homepage cards remain sharp. Smaller consumers can request a smaller box.
const sizes = [100, 200, 400, 1024];
const dlcs = /^(https?:\/\/(?:apex\.)?dlc\.services)\/(?:thumbs|iiif-img)\/((?:v[23]\/)?\d+\/\d+\/[^/?#]+)(?:\/full\/[^/]+\/0\/default\.jpg|\/)?$/i;

export function thumbnailUrl(url, width = 1024) {
  if (!url) return undefined;
  // Preserve custom crops, rotations, signed URLs and non-DLCS image providers.
  const match = url.match(dlcs);
  if (!match) return url;
  const size = sizes.find((n) => n >= width) ?? sizes.at(-1);
  return `${match[1]}/thumbs/${match[2]}/full/!${size},${size}/0/default.jpg`;
}

// The first exhibition canvas is often an introduction containing only text.
// HSS yields painting services in reading order, including Choice / SpecificResource.
// Only DLCS has our known size presets. An arbitrary service id isn't an image URL.
export function paintingCover(services) {
  const service = services.find(({ id }) => dlcs.test(id));
  return service && thumbnailUrl(service.id);
}
