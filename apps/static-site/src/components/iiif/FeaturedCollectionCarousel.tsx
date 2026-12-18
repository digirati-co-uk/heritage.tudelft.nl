"use client";

import { useTranslations } from "next-intl";
import { Children, type ReactNode, useEffect, useId, useRef, useState } from "react";

const arrowClass =
  "flex size-11 shrink-0 items-center justify-center rounded-full border border-black enabled:hover:bg-black enabled:hover:text-white disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

function CarouselChevron({ previous = false }: { previous?: boolean }) {
  return (
    <svg aria-hidden="true" className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d={previous ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FeaturedCollectionCarousel({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const t = useTranslations();
  const id = useId();
  const ref = useRef<HTMLUListElement>(null);
  const count = Children.count(children);
  const [pages, setPages] = useState([0]);
  const [activePage, setActivePage] = useState(0);
  // Keep the controls on one line even for long collections of cabinets.
  const firstDot = Math.max(0, Math.min(activePage - 2, pages.length - 5));

  useEffect(() => {
    const list = ref.current;
    if (!list) return;
    let offsets = [0];

    const updateActivePage = () => {
      setActivePage(
        offsets.reduce(
          (closest, offset, index) =>
            Math.abs(list.scrollLeft - offset) < Math.abs(list.scrollLeft - (offsets[closest] ?? 0)) ? index : closest,
          0,
        ),
      );
    };
    const measure = () => {
      const first = list.children[0]?.getBoundingClientRect();
      const second = list.children[1]?.getBoundingClientRect();
      const maxScroll = list.scrollWidth - list.clientWidth;
      offsets = [0];

      if (first?.width && second && maxScroll > 1) {
        const stride = second.left - first.left;
        const gap = stride - first.width;
        const perPage = Math.max(1, Math.floor((list.clientWidth + gap + 1) / stride));
        for (let index = perPage; index < count; index += perPage) {
          const card = list.children[index]?.getBoundingClientRect();
          if (!card) break;
          const offset = Math.min(card.left - first.left, maxScroll);
          offsets.push(offset);
          if (offset === maxScroll) break;
        }
      }

      setPages(offsets);
      updateActivePage();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(list);
    list.addEventListener("scroll", updateActivePage, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", updateActivePage);
    };
  }, [count]);

  function goToPage(page: number) {
    const offset = pages[page];
    if (offset !== undefined) ref.current?.scrollTo({ left: offset });
  }

  return (
    <>
      <ul
        id={id}
        ref={ref}
        aria-label={t("Featured collections")}
        tabIndex={pages.length > 1 ? 0 : undefined}
        className="grid auto-cols-[85%] grid-flow-col snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain motion-safe:scroll-smooth [scrollbar-width:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black sm:auto-cols-[calc((100%-1rem)/2)] lg:auto-cols-[calc((100%-2rem)/3)] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </ul>
      {pages.length > 1 || footer ? (
        <div
          className={
            footer ? "mt-4 flex justify-end gap-4 sm:items-center md:grid md:grid-cols-[1fr_minmax(0,2fr)_1fr]" : "mt-4"
          }
        >
          {pages.length > 1 ? (
            <div className="col-start-2 hidden items-center justify-center gap-3 sm:flex sm:max-md:mr-auto">
              <button
                type="button"
                aria-label={t("Previous collections")}
                aria-controls={id}
                disabled={activePage === 0}
                onClick={() => goToPage(activePage - 1)}
                className={arrowClass}
              >
                <CarouselChevron previous />
              </button>
              {count > 3 ? (
                <div className="flex flex-wrap justify-center">
                  {pages.slice(firstDot, firstDot + 5).map((offset, index) => {
                    const page = firstDot + index;
                    return (
                      <button
                        key={offset}
                        type="button"
                        aria-label={t("Collection page", { page: page + 1, total: pages.length })}
                        aria-controls={id}
                        aria-current={page === activePage ? "true" : undefined}
                        onClick={() => goToPage(page)}
                        className="flex size-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-black"
                      >
                        <span
                          aria-hidden="true"
                          className={`rounded-full border border-black ${page === activePage ? "size-4 bg-black" : "size-3 bg-white"}`}
                        />
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <button
                type="button"
                aria-label={t("Next collections")}
                aria-controls={id}
                disabled={activePage === pages.length - 1}
                onClick={() => goToPage(activePage + 1)}
                className={arrowClass}
              >
                <CarouselChevron />
              </button>
            </div>
          ) : null}
          {footer ? <div className="col-start-3 text-right">{footer}</div> : null}
        </div>
      ) : null}
    </>
  );
}
