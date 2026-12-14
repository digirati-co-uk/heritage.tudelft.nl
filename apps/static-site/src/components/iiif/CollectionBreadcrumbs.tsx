import { Link } from "@/i18n/navigation";
import type { Collection, InternationalString } from "@iiif/presentation-3";
import { useTranslations } from "next-intl";
import { twMerge } from "tailwind-merge";
import { AutoLanguage } from "../pages/AutoLanguage";

export function CollectionBreadcrumbs({
  partOf,
  className,
  current,
}: { partOf?: Collection["partOf"]; className?: string; current?: InternationalString }) {
  const t = useTranslations();
  const filtered = (partOf ?? []).filter((part) => part["hss:slug"]);

  if (filtered.length === 0) return null;

  return (
    <nav
      aria-label={t("Collection path")}
      className={twMerge("w-full max-w-screen-xl px-5 py-5 lg:px-10", className ?? "")}
    >
      <ol className="flex gap-2 items-baseline flex-wrap">
        {filtered.map((part, n) => {
          const slug = part["hss:slug"] === "featured" ? "/collections" : `/${part["hss:slug"]}`;
          return (
            <li
              key={part.id}
              className={twMerge("min-w-0 break-words", n === 0 ? "text-3xl" : "", "flex items-center gap-2")}
            >
              {n > 0 && <span aria-hidden="true">→</span>}
              <Link href={slug} className="min-w-0 break-words hover:underline">
                <AutoLanguage>{part.label}</AutoLanguage>
              </Link>
            </li>
          );
        })}
        {current && (
          <li aria-current="page" className="flex min-w-0 items-center gap-2 break-words">
            <span aria-hidden="true">→</span>
            <AutoLanguage>{current}</AutoLanguage>
          </li>
        )}
      </ol>
    </nav>
  );
}
