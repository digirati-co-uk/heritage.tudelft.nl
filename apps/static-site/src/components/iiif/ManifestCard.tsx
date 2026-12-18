import { Link, getObjectSlug } from "@/i18n/navigation";
import type { Collection } from "@iiif/presentation-3";
import { AutoLanguage } from "../pages/AutoLanguage";
import { CardImage } from "./CardImage";
import { getCardThumbnail, stripCardMarkup } from "./card-preview";

export function ManifestCard({ manifest }: { manifest: Collection["items"][number] }) {
  const href = manifest["hss:slug"]
    ? `/${getObjectSlug(manifest["hss:slug"])}`
    : manifest.id.replace(/^.*\/manifests\/(.+)\/manifest\.json$/, "/objects/$1");

  return (
    <Link
      href={href}
      className="cut-corners group flex h-full flex-col bg-[var(--card-color)] text-black focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-black"
    >
      <CardImage src={getCardThumbnail(manifest)} contain />
      <div className="flex-1 break-words p-4 pb-6 sm:p-5 sm:pb-6">
        <h3 className="line-clamp-4 font-mono text-sm underline-offset-4 group-hover:underline group-focus-visible:underline">
          <AutoLanguage>{manifest.label}</AutoLanguage>
        </h3>
        {manifest.summary ? (
          <p className="mt-2 line-clamp-4 text-base leading-snug">
            <AutoLanguage mapString={stripCardMarkup}>{manifest.summary}</AutoLanguage>
          </p>
        ) : null}
      </div>
    </Link>
  );
}
