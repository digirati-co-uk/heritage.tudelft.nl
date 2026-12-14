import { Link } from "@/i18n/navigation";
import type { Publication } from "contentlayer/generated";
import { CardImage } from "./CardImage";

export function RelatedPublicationCard({ publication, locale }: { publication: Publication; locale: string }) {
  const date = publication.date ? new Date(publication.date) : undefined;
  const formattedDate =
    date && !Number.isNaN(date.valueOf())
      ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(date)
      : undefined;

  return (
    <Link
      href={`/publications/${publication.id}`}
      className="cut-corners group flex h-full flex-col bg-[var(--card-color)] text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-black"
    >
      <CardImage src={publication.hero || publication.image} />
      <div className="flex flex-1 flex-col gap-2 break-words p-5 pb-6">
        <h3 className="text-xl font-bold underline-offset-4 group-hover:underline group-focus-visible:underline">
          {publication.title}
        </h3>
        {publication.description ? <p className="line-clamp-3">{publication.description}</p> : null}
        {publication.author || publication.date ? (
          <div className="mt-auto pt-2 text-sm">
            {publication.author ? <p>{publication.author}</p> : null}
            {formattedDate ? <time dateTime={publication.date}>{formattedDate}</time> : publication.date}
          </div>
        ) : null}
      </div>
    </Link>
  );
}
