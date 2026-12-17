import { getFixedSizesFromService, pickBestFromCandidates } from "@iiif/helpers";
import type { Collection, MetadataItem } from "@iiif/presentation-3";

export type CollectionCardItem = Extract<Collection["items"][number], { type: "Collection" }>;

export function isShortDescription(item: MetadataItem) {
  return item.label?.en?.includes("Short description") || item.label?.nl?.includes("Korte beschrijving");
}

export function isDescription(item: MetadataItem) {
  return Object.values(item.label ?? {}).some((labels) =>
    labels?.some((label) => /^(description|beschrijving)$/i.test(label.trim())),
  );
}

export function collectionOverviewText(collection: Pick<Collection, "metadata" | "summary">) {
  const description = collection.metadata?.find(
    (item) =>
      isDescription(item) && Object.values(item.value ?? {}).some((lines) => lines?.some((line) => line.trim())),
  );
  return description?.value ?? collection.summary ?? collection.metadata?.find(isShortDescription)?.value;
}

export function stripCardMarkup(text: string) {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getCollectionCardHref(collection: CollectionCardItem) {
  return collection["hss:slug"] ? `/${collection["hss:slug"]}` : collection.id;
}

export function getCardThumbnail(resource: Collection | Collection["items"][number]) {
  const thumbnail = resource.thumbnail?.[0];
  const services = thumbnail && "service" in thumbnail ? (thumbnail.service ?? []) : [];
  const { best } = pickBestFromCandidates({ width: 800, height: 800 }, [
    () => services.flatMap(getFixedSizesFromService),
  ]);
  if (best) return best.id;

  for (const service of services) {
    const profile = Array.isArray(service.profile) ? service.profile[0] : service.profile;
    if (typeof profile !== "string") continue;
    const id = "id" in service ? service.id : service["@id"];
    if (typeof id !== "string") continue;
    const base = id.replace(/\/$/, "");
    if (profile === "level2" || profile.endsWith("/level2.json")) return `${base}/full/!800,800/0/default.jpg`;
    if (profile === "level1" || profile.endsWith("/level1.json")) return `${base}/full/800,/0/default.jpg`;
  }

  return thumbnail?.id;
}
