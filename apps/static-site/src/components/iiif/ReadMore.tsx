"use client";

import type { InternationalString } from "@iiif/presentation-3";
import { useLocale } from "next-intl";
import { useId, useState } from "react";
import { AutoLanguage, type AutoLanguageProps } from "../pages/AutoLanguage";

function splitParagraphs(text: string) {
  const trimmed = text.trim();
  const paragraphPattern = /<p(?:\s[^>]*)?>[\s\S]*?<\/p>/gi;
  const paragraphs = trimmed.match(paragraphPattern);
  if (paragraphs && !trimmed.replace(paragraphPattern, "").trim()) return paragraphs;
  if (!/<[a-z][^>]*>/i.test(text)) return trimmed.split(/\s*\n\s*/);
  return [text];
}

export function ReadMore({
  label,
  closeLabel,
  first,
  previewSize = 1,
  className,
  children,
  ...props
}: AutoLanguageProps & { previewSize?: number; label?: string; closeLabel?: string; children: InternationalString }) {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const locale = useLocale();
  const localized = [children[locale], children.en, children.nl, ...Object.values(children)]
    .map((values) => (Array.isArray(values) ? values : [values]).filter((value): value is string => !!value?.trim()))
    .find((values) => values.length > 0);
  const paragraphs = localized?.flatMap(splitParagraphs);
  if (!paragraphs?.length) return null;

  // A single long opening paragraph can already fill a phone screen.
  const visibleCount = (paragraphs[0]?.length ?? 0) > 450 ? 1 : previewSize;
  const canExpand = first && label && paragraphs.length > visibleCount;

  return (
    <div className={`with-link ${className ?? ""}`}>
      <AutoLanguage {...props}>
        {{
          [locale]: canExpand ? paragraphs.slice(0, visibleCount) : paragraphs,
        }}
      </AutoLanguage>
      {canExpand ? (
        <>
          <div id={id} hidden={!isOpen} className="space-y-4">
            <AutoLanguage {...props}>{{ [locale]: paragraphs.slice(visibleCount) }}</AutoLanguage>
          </div>
          <button
            aria-controls={id}
            aria-expanded={isOpen}
            className="underline underline-offset-4"
            type="button"
            onClick={() => setIsOpen(!isOpen)}
          >
            {isOpen ? closeLabel || label : label}
          </button>
        </>
      ) : null}
    </div>
  );
}
