"use client";

import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";
import { twMerge } from "tailwind-merge";

const paths = {
  search: "m21 21-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  filters: "M3 6h9m4 0h5M3 12h4m4 0h10M3 18h13m4 0h1M12 3v6M7 9v6m9 0v6",
  close: "m6 6 12 12M18 6 6 18",
  results: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  external: "M13 3h8v8m0-8-10 10m6 0v7H4V7h7",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  check: "m5 12 5 5L20 7",
};

export function SearchIcon({ name, className = "size-6" }: { name: keyof typeof paths; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d={paths[name]} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export const searchButton =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 p-2.5 hover:bg-gray-200 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1d1f71]";

export function SearchLoading() {
  const t = useTranslations();
  return (
    <>
      <div aria-hidden="true" className="search-progress" />
      <output className="block p-4">{t("Searching collections")}</output>
    </>
  );
}

export function SearchUnavailable() {
  const t = useTranslations();
  return (
    <p className="p-4 text-red-800" role="alert">
      {t("Search unavailable")}
    </p>
  );
}

export function SearchInput({
  value,
  onChange,
  onSearch,
  onCancelFocus,
  inputRef,
  children,
  className,
}: {
  value: string;
  onChange: (query: string) => void;
  onSearch: () => void;
  onCancelFocus: () => void;
  inputRef?: Ref<HTMLInputElement>;
  children?: ReactNode;
  className?: string;
}) {
  const t = useTranslations();
  return (
    <form
      aria-label={t("Search")}
      className={twMerge("flex min-w-0 flex-1 items-stretch bg-white text-black", className)}
      onBlur={onCancelFocus}
      onSubmit={(event) => {
        event.preventDefault();
        // Safari does not always focus a clicked submit button.
        event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
        onSearch();
      }}
    >
      <input
        ref={inputRef}
        type="search"
        aria-label={t("Search")}
        placeholder={t("Search heritage placeholder")}
        value={value}
        onChange={(event) => {
          onCancelFocus();
          onChange(event.target.value);
        }}
        className="min-w-0 flex-1 appearance-none bg-white px-3 text-base placeholder:text-gray-600 focus:outline focus:outline-2 focus:-outline-offset-2 focus:outline-[#1d1f71] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          className={searchButton}
          aria-label={t("Clear search query")}
          onClick={(event) => {
            onCancelFocus();
            onChange("");
            event.currentTarget.form?.querySelector("input")?.focus({ preventScroll: true });
          }}
        >
          <SearchIcon name="close" className="size-4" />
        </button>
      )}
      <button type="submit" className={searchButton} aria-label={t("Search")}>
        <SearchIcon name="search" />
      </button>
      {children}
    </form>
  );
}
