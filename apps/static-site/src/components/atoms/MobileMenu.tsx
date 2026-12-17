"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { CloseIcon } from "../icons/CloseIcon";

const exitFallback = 400;

/**
 * The navigation for screens narrower than `lg`: a modal dialog that drops down from the top of the window and
 * replaces the header while open, with the close button where the menu button was. It lifts away again on close.
 * The modal dialog keeps focus inside, makes the page inert and returns focus to the menu button.
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState(false);
  const t = useTranslations();

  const finish = useCallback(() => {
    clearTimeout(timer.current);
    const dialog = menu.current;
    if (!dialog) return;
    delete dialog.dataset.closing;
    if (dialog.open) dialog.close();
  }, []);

  const close = useCallback(
    (animate = true) => {
      const dialog = menu.current;
      if (!dialog?.open || dialog.dataset.closing !== undefined) return;
      if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      dialog.dataset.closing = "";
      // animationend never fires if the animation is skipped, for example in a background tab.
      timer.current = setTimeout(finish, exitFallback);
    },
    [finish],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the menu.
  useEffect(() => {
    close();
  }, [pathname, close]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const change = () => close(false);
    desktop.addEventListener("change", change);
    return () => {
      desktop.removeEventListener("change", change);
      clearTimeout(timer.current);
    };
  }, [close]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={t("Menu")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          finish();
          menu.current?.showModal();
          setOpen(true);
        }}
        className="-ms-2.5 flex size-11 items-center justify-center"
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
          <path fill="currentColor" d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
        </svg>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Native dialog cancellation handles Escape and the close button supports keyboard activation. */}
      <dialog
        ref={menu}
        aria-label={t("Menu")}
        data-mobile-menu=""
        className="mobile-menu fixed inset-x-0 top-0 m-0 max-h-[100dvh] w-full max-w-none overflow-y-auto overscroll-contain bg-[#1D1F71] p-0 font-mono text-white shadow-[0_12px_40px_rgb(0_0_0/0.35)] backdrop:bg-black/50 lg:hidden"
        onCancel={(event) => {
          // Escape plays the same exit as the close button.
          event.preventDefault();
          close();
        }}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && event.animationName === "menu-lift") finish();
        }}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          // The dialog element itself is only hit through its backdrop; its content fills it.
          if (event.target === event.currentTarget || (event.target as Element).closest("a")) close();
        }}
      >
        <div className="mx-auto max-w-screen-xl px-5 pb-6 md:px-10">
          <div className="flex h-16 items-center gap-5 border-b border-white/20">
            <button
              type="button"
              aria-label={t("Close")}
              className="-ms-2.5 flex size-11 items-center justify-center"
              onClick={() => close()}
            >
              <CloseIcon fill="#fff" />
            </button>
            <Link href="/" className="uppercase max-sm:mx-auto max-sm:pe-11">
              {t("Academic Heritage")}
            </Link>
          </div>
          <ul className="flex flex-wrap items-center text-lg">{children}</ul>
        </div>
      </dialog>
    </div>
  );
}
