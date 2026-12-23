"use client";

import { facetConfig } from "@/facets";
import type { SearchFields } from "@/search";
import { getValue } from "@iiif/helpers";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Label, Slider, SliderOutput, SliderThumb, SliderTrack } from "react-aria-components";
import { useRange, useRefinementList } from "react-instantsearch";
import { CollectionFacet, type useCollectionTree } from "./CollectionFacet";

export function usePageTypeLabel() {
  const t = useTranslations();
  return (value: string) => {
    switch (value.toLowerCase()) {
      case "manifest":
      case "object":
        return t("Search object");
      case "collection":
        return t("Collection");
      case "exhibition":
        return t("Exhibition");
      case "publication":
        return t("Publication");
      case "article":
        return t("Article");
      default:
        return value;
    }
  };
}

function Checkboxes({
  attribute,
  title,
  label = (value) => value,
  open = false,
}: {
  attribute: string;
  title: string;
  label?: (value: string) => string;
  open?: boolean;
}) {
  const t = useTranslations();
  const { items, refine, canToggleShowMore, isShowingMore, toggleShowMore } = useRefinementList({
    attribute,
    limit: 8,
    showMore: true,
    showMoreLimit: 30,
    operator: "or",
  });

  if (!items.length) return null;

  return (
    <details open={open || undefined} className="border-b border-black/30">
      <summary className="cursor-pointer px-3 py-3 font-bold uppercase">{title}</summary>
      <div className="px-3 pb-2">
        {items.map((item) => (
          <label
            key={item.value}
            className="flex min-h-9 cursor-pointer items-center justify-between gap-2 px-1 hover:bg-black/5"
          >
            <span className="min-w-0 break-words">
              {label(item.label)} <span className="text-sm tabular-nums">({item.count})</span>
            </span>
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-[#1d1f71]"
              checked={item.isRefined}
              onChange={() => refine(item.value)}
            />
          </label>
        ))}
        {canToggleShowMore && (
          <button type="button" className="min-h-9 px-1 underline underline-offset-2" onClick={toggleShowMore}>
            {t(isShowingMore ? "Show less" : "Show more")}
          </button>
        )}
      </div>
    </details>
  );
}

function PeriodSlider() {
  const t = useTranslations();
  const { start, range, canRefine, refine } = useRange({ attribute: "year" });
  const [draft, setDraft] = useState<number[]>();
  const [from, to] = start;
  if (!canRefine || range.min === undefined || range.max === undefined) return null;

  const min = Math.min(range.min, typeof from === "number" && Number.isFinite(from) ? from : range.min);
  const max = Math.max(range.max, typeof to === "number" && Number.isFinite(to) ? to : range.max);

  if (min >= max) return null;

  const value = draft ?? [
    typeof from === "number" && Number.isFinite(from) ? from : min,
    typeof to === "number" && Number.isFinite(to) ? to : max,
  ];

  return (
    <details className="border-b border-black/30">
      <summary className="cursor-pointer px-3 py-3 font-bold uppercase">{t("Search period")}</summary>
      <Slider<number[]>
        // Inset so the thumbs, which centre on the track ends, never touch the panel edge or get clipped.
        className="mx-3 mb-3 border border-black/15 bg-white px-5 pb-2 pt-3"
        minValue={min}
        maxValue={max}
        value={value}
        formatOptions={{ useGrouping: false }}
        onChange={setDraft}
        onChangeEnd={([first, last]) => {
          refine([first, last]);
          setDraft(undefined);
        }}
      >
        <div className="flex justify-between gap-2">
          <Label className="sr-only">{t("Search period")}</Label>
          <SliderOutput className="w-full text-center text-sm font-medium tabular-nums">
            {({ state }) => `${state.values[0]} – ${state.values[1]}`}
          </SliderOutput>
        </div>
        <SliderTrack className="relative flex h-10 items-center">
          {({ state }) => (
            <>
              <div className="h-1 w-full rounded bg-gray-400" />
              <div
                className="absolute h-1 rounded bg-[#1d1f71]"
                style={{
                  left: `${state.getThumbPercent(0) * 100}%`,
                  right: `${(1 - state.getThumbPercent(1)) * 100}%`,
                }}
              />
              {[t("Search start year"), t("Search end year")].map((label, index) => (
                <SliderThumb
                  key={index}
                  index={index}
                  aria-label={label}
                  className="top-1/2 size-5 rounded-full border-2 border-[#1d1f71] bg-white data-[dragging]:bg-[#1d1f71] data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2"
                />
              ))}
            </>
          )}
        </SliderTrack>
      </Slider>
    </details>
  );
}

export function SearchFilters({
  fields,
  topics,
  tree,
}: {
  fields: SearchFields;
  topics: string[];
  tree: ReturnType<typeof useCollectionTree>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const pageTypeLabel = usePageTypeLabel();

  return (
    <>
      <Checkboxes attribute={fields.pageType} title={t("Search page type")} label={pageTypeLabel} open />
      <CollectionFacet tree={tree} attribute={fields.collections} />
      {fields.objectType && <Checkboxes attribute={fields.objectType} title={t("Search object type")} />}
      {fields.year && <PeriodSlider />}
      {topics
        .filter(
          (field) =>
            field !== fields.objectType &&
            (fields.objectType !== "objectType" || (field !== "topic_format" && field !== "topic_exampleOfWork")),
        )
        .map((field) => {
          const name = field.slice("topic_".length);
          const configuredLabel = facetConfig.metadata[name]?.label;
          const title = configuredLabel ? getValue(configuredLabel, { language: locale }) : name;
          return <Checkboxes key={field} attribute={field} title={title} />;
        })}
    </>
  );
}
