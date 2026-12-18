import type { InternationalString } from "@iiif/presentation-3";
import { useId } from "react";
import { AutoLanguage } from "../pages/AutoLanguage";

export function CollectionListingBox({
  heading,
  entries,
}: {
  heading: string;
  entries: { id: string; label: InternationalString }[];
}) {
  const headingId = useId();

  return (
    <nav aria-labelledby={headingId} className="cut-corners w-full bg-[var(--card-color)] p-6 text-black">
      <h2 id={headingId} className="mb-3 text-xl font-bold uppercase">
        {heading}
      </h2>
      <ul className="ms-6 list-disc space-y-2 text-xl">
        {entries.map(({ id, label }) => (
          <li key={id} className="ps-1">
            <a href={`#${encodeURIComponent(id)}`} className="break-words underline underline-offset-4">
              <AutoLanguage>{label}</AutoLanguage>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
