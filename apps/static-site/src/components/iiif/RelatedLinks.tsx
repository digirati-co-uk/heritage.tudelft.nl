import type { RelatedLink } from "@/helpers/collection-relationships";
import { Link } from "@/i18n/navigation";

export function RelatedLinks({ heading, links }: { heading: string; links: RelatedLink[] }) {
  if (links.length === 0) return null;

  return (
    <nav aria-label={heading} className="cut-corners bg-[var(--card-color)] p-6 text-black">
      <h2 className="mb-3 font-mono uppercase">{heading}</h2>
      <ul className="space-y-2">
        {links.map(({ href, title }) => (
          <li key={href}>
            <Link href={href} className="block break-words underline underline-offset-4">
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
