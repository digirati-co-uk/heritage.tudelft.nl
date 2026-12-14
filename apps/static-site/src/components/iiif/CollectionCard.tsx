import { Link } from "@/i18n/navigation";
import { getValue } from "@iiif/helpers";
import { useLocale, useTranslations } from "next-intl";
import { AutoLanguage } from "../pages/AutoLanguage";
import { CardImage } from "./CardImage";
import { type CollectionCardItem, getCardThumbnail, getCollectionCardHref, stripCardMarkup } from "./card-preview";

export function CollectionCard({ collection, id }: { collection: CollectionCardItem; id?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const title = getValue(collection.label, { language: locale, fallbackLanguages: ["en", "nl"] }) || t("Untitled");
  const summary =
    collection.metadata?.find(
      (item) => item.label?.en?.includes("Short description") || item.label?.nl?.includes("Korte beschrijving"),
    )?.value ?? collection.summary;
  const items = collection.items ?? [];
  const collectionCount = items.filter((item) => item.type === "Collection").length;
  const objectCount = items.filter((item) => item.type === "Manifest").length;
  const totalCount = collection["hss:totalItems"] ?? items.length;
  const counts = [
    collectionCount > 0 && t("Subcollections in collection", { count: collectionCount }),
    objectCount > 0 && t("Objects in collection", { count: objectCount }),
    !collectionCount && !objectCount && totalCount > 0 && t("Items in collection", { count: totalCount }),
  ].filter(Boolean);

  return (
    <Link
      id={id}
      href={getCollectionCardHref(collection)}
      aria-label={title}
      className="cut-corners group flex h-full scroll-mt-24 flex-col bg-[var(--card-color)] text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-black"
    >
      <CardImage src={getCardThumbnail(collection)} />
      <div className="flex flex-1 flex-col break-words p-4 pb-6 sm:p-5 sm:pb-6">
        <h3 className="line-clamp-4 text-2xl font-bold leading-tight underline-offset-4 group-hover:underline group-focus-visible:underline lg:text-3xl">
          {title}
        </h3>
        {summary ? (
          <p className="mt-2 line-clamp-4 text-lg leading-snug lg:text-xl">
            <AutoLanguage mapString={stripCardMarkup}>{summary}</AutoLanguage>
          </p>
        ) : null}
        {counts.length > 0 ? (
          <p className="mt-auto pt-6 text-lg leading-snug lg:text-xl">{counts.join(" · ")}</p>
        ) : null}
      </div>
    </Link>
  );
}
