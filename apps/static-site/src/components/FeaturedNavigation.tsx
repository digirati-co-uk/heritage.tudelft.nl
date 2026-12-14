"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

export type FeaturedLink = { href: string; title: string; descendants: string[] };

export function FeaturedNavigation({ links }: { links: FeaturedLink[] }) {
  const t = useTranslations();
  const path = usePathname();
  const id = useId();
  const [open, setOpen] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const root = useRef<HTMLLIElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
    return () => clearTimeout(hoverTimer.current);
  }, [path]);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <li
      ref={root}
      className="relative"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && window.matchMedia("(min-width: 1024px)").matches) {
          hoverTimer.current = setTimeout(() => setOpen(true), 160);
        }
      }}
      onPointerLeave={(event) => {
        clearTimeout(hoverTimer.current);
        if (event.pointerType === "mouse" && !root.current?.contains(document.activeElement)) setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <div className="flex items-center justify-center">
        <Link
          href="/collections"
          aria-current={path === "/collections" ? "page" : path.startsWith("/collections/") ? "location" : undefined}
          className="uppercase underline-offset-4 hover:underline aria-[current]:underline"
          onClick={() => setOpen(false)}
        >
          {t("Collections")}
        </Link>
        {links.length > 0 && (
          <button
            type="button"
            ref={toggle}
            aria-controls={id}
            aria-expanded={open}
            aria-label={t("Featured collections")}
            className="flex size-11 items-center justify-center lg:w-7"
            onClick={() => {
              clearTimeout(hoverTimer.current);
              setOpen(!open);
            }}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" className={open ? "rotate-180" : ""}>
              <path d="m2 5 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        )}
      </div>
      <ul
        id={id}
        hidden={!open}
        className="z-40 bg-[#1D1F71] px-5 py-3 text-center text-base lg:absolute lg:-left-5 lg:w-80 lg:text-left lg:shadow-lg"
      >
        {links.map(({ href, title, descendants }) => (
          <li key={href}>
            <Link
              href={href}
              className="block py-3 underline-offset-4 hover:underline aria-[current]:underline"
              aria-current={path === href ? "page" : descendants.includes(path) ? "location" : undefined}
              onClick={() => setOpen(false)}
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
