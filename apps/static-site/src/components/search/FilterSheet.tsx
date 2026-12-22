"use client";

import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";
import { useInstantSearch } from "react-instantsearch";
import { SearchIcon, searchButton } from "./SearchControls";

// One curve for every filter motion, so opening and closing feel like the same gesture played forwards and back.
const motion = "duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:duration-0";

/**
 * Filters beside or over the results.
 *
 * - Mobile: a sheet rising from the bottom over the lower part of the results, which stay visible above it.
 *   It slides back down when dismissed.
 * - Larger screens, floating search: a column on the right of the panel. It widens from zero while the results
 *   narrow beside it, so the two never overlap; its fixed-width contents move with the leading edge.
 * - Larger screens, full search page (`sidebar`): a static column beside the results.
 *
 * The filters stay mounted while hidden so their refinements keep applying to the results. Hidden filters use
 * `visibility: hidden`, which removes them from the tab order and the accessibility tree once the exit has played.
 */
export function FilterSheet({
  id,
  open,
  onClose,
  closeRef,
  sidebar = false,
  children,
}: {
  id?: string;
  open: boolean;
  onClose: () => void;
  closeRef?: Ref<HTMLButtonElement>;
  sidebar?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations();
  const { results } = useInstantSearch();
  const count = results?.__isArtificial ? 0 : (results?.nbHits ?? 0);

  return (
    <>
      {/* Pointer convenience only: the close and show-results buttons and Escape dismiss the sheet too. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: keyboard users dismiss the sheet with its buttons or Escape. */}
      <div
        aria-hidden="true"
        data-filter-scrim=""
        onClick={onClose}
        className={`${sidebar ? "fixed z-[55]" : "absolute z-20"} inset-0 bg-black/40 ${motion} md:hidden ${
          open
            ? "visible opacity-100 transition-opacity"
            : "invisible opacity-0 transition-[opacity,visibility] pointer-events-none"
        }`}
      />
      <aside
        id={id}
        aria-label={t("Search filters")}
        data-open={open || undefined}
        className={`flex min-h-0 flex-col bg-gray-100 text-black ${motion} ${
          sidebar
            ? "fixed inset-x-0 bottom-0 z-[60] h-[min(85dvh,46rem)] md:visible md:static md:z-auto md:order-2 md:h-auto md:translate-y-0 md:self-start md:shadow-none md:transition-none"
            : // On larger screens the width is the animation; the parent row reflows the results alongside it.
              "absolute inset-x-0 bottom-0 z-30 h-[min(85%,46rem)] md:relative md:inset-auto md:z-auto md:h-auto md:shrink-0 md:translate-y-0 md:w-0 md:overflow-clip md:border-s md:border-transparent md:bg-clip-padding md:shadow-none md:data-[open]:w-[var(--filters-width)] md:data-[open]:border-black/20"
        } ${
          // Visibility only transitions on the way out, so the exit plays before the filters leave the tab order;
          // opening shows them at once, so they can take focus in the same frame.
          open
            ? `visible translate-y-0 shadow-[0_-8px_30px_rgb(0_0_0/0.25)] max-md:motion-safe:animate-[search-sheet-up_300ms_cubic-bezier(0.32,0.72,0,1)] transition-[transform] ${sidebar ? "" : "md:transition-[width,border-color]"}`
            : `invisible translate-y-full transition-[transform,visibility] ${sidebar ? "" : "md:transition-[width,border-color,visibility]"}`
        }`}
      >
        <div
          className={`flex min-h-0 flex-1 flex-col ${sidebar ? "" : "md:absolute md:inset-y-0 md:left-0 md:w-[var(--filters-width)]"}`}
        >
          <div
            className={`relative flex shrink-0 items-center gap-2 border-b border-black/20 bg-white ps-3 ${sidebar ? "md:hidden" : ""}`}
          >
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-1.5 h-1 w-10 -translate-x-1/2 bg-black/25 md:hidden"
            />
            <h2 className="me-auto pt-1 font-bold uppercase">{t("Search filters")}</h2>
            <button
              ref={closeRef}
              type="button"
              className={searchButton}
              onClick={onClose}
              aria-label={t("Search close filters")}
            >
              <SearchIcon name="close" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto overscroll-contain">{children}</div>
          <div
            className={`shrink-0 border-t border-black/20 bg-white p-2 md:hidden ${sidebar ? "pb-[max(0.5rem,env(safe-area-inset-bottom))]" : ""}`}
          >
            <button
              type="button"
              className="min-h-11 w-full bg-[#1d1f71] px-3 font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1f71]"
              onClick={onClose}
            >
              {t("Search show results", { count })}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
