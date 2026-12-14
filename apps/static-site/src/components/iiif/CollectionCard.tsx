import { Link, getObjectSlug } from "@/i18n/navigation";
import { getFixedSizesFromService, getValue, pickBestFromCandidates } from "@iiif/helpers";
import type { Collection } from "@iiif/presentation-3";
import { useLocale, useTranslations } from "next-intl";
import { AutoLanguage } from "../pages/AutoLanguage";

function stripHtml(text: string) {
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

export function CollectionCard({
  collection,
  id,
}: { collection: Collection["items"][number]; id?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const summary =
    collection.metadata?.find(
      (item) =>
        item.label?.en?.includes("Short description") ||
        item.label?.nl?.includes("Korte beschrijving"),
    )?.value ?? collection.summary;
  const thumbnail = collection.thumbnail?.[0];
  const service = thumbnail && "service" in thumbnail ? thumbnail.service?.[0] : undefined;
  const serviceId = service && ("id" in service ? service.id : service["@id"]);
  // Level-0 services can supply larger advertised sizes even when the source thumbnail is small.
  const profile = Array.isArray(service?.profile) ? service.profile[0] : service?.profile;
  const levelZero = typeof profile === "string" && (profile === "level0" || profile.endsWith("/level0.json"));
  let src = thumbnail?.id;
  if (service && levelZero) {
    const { best } = pickBestFromCandidates({ width: 800, height: 800 }, [() => getFixedSizesFromService(service)]);
    src = best?.id || src;
  } else if (typeof serviceId === "string") {
    src = `${serviceId.replace(/\/$/, "")}/full/!800,800/0/default.jpg`;
  }
  const countLabel = collection.items?.some((item) => item.type === "Collection")
    ? "Items in collection"
    : "Objects in collection";

  return (
    <Link
      id={id}
      href={`/${getObjectSlug(collection["hss:slug"])}`}
      aria-label={getValue(collection.label, { language: locale })}
      className="cut-corners group flex h-full flex-col bg-[var(--card-color)] text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-black"
    >
      <div className="cut-corners relative aspect-square w-full shrink-0 bg-zinc-300">
        {src ? (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover group-hover:scale-110 scale-100 transition-transform duration-1000"
          />
        ) : null}
      </div>
      <div className="flex flex-1 flex-col break-words p-4 pb-6 sm:p-5 sm:pb-6">
        <h3 className="text-2xl font-bold leading-tight underline-offset-4 group-hover:underline group-focus-visible:underline lg:text-3xl">
          <AutoLanguage>{collection.label}</AutoLanguage>
        </h3>
        {summary ? (
          <p className="mt-2 text-lg leading-snug lg:text-xl">
            <AutoLanguage mapString={stripHtml}>{summary}</AutoLanguage>
          </p>
        ) : null}
        {collection["hss:totalItems"] !== undefined ? (
          <p className="mt-auto pt-8 text-lg leading-snug lg:text-xl">
            {t(countLabel, { count: collection["hss:totalItems"] })}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
