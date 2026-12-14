import type { RelatedEditorialEntry } from "@/helpers/collection-relationships";
import { Link } from "@/i18n/navigation";
import { CardImage } from "./CardImage";
import { stripCardMarkup } from "./card-preview";

export function RelatedEditorialCard({ entry, locale }: { entry: RelatedEditorialEntry; locale: string }) {
  const date = entry.date ? new Date(entry.date) : undefined;
  const formattedDate =
    date && !Number.isNaN(date.valueOf())
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date)
      : undefined;
  const description = entry.description && stripCardMarkup(entry.description);

  return (
    <Link
      href={entry.href}
      className="cut-corners group flex h-full flex-col bg-[var(--card-color)] text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-black"
    >
      <CardImage src={entry.image} />
      <div className="flex flex-1 flex-col gap-2 break-words p-5 pb-6">
        <h3 className="text-xl font-bold underline-offset-4 group-hover:underline group-focus-visible:underline">
          {entry.title}
        </h3>
        {description ? <p className="line-clamp-3">{description}</p> : null}
        {entry.author || entry.date ? (
          <div className="mt-auto pt-2 text-sm">
            {entry.author ? <p>{entry.author}</p> : null}
            {formattedDate ? <time dateTime={entry.date}>{formattedDate}</time> : entry.date}
          </div>
        ) : null}
      </div>
    </Link>
  );
}
