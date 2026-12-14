"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef } from "react";
import { CloseIcon } from "../icons/CloseIcon";

export function MobileMenu({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const t = useTranslations();

  useEffect(() => {
    menu.current?.close();
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const close = () => menu.current?.close();
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-label={t("Menu")}
        aria-haspopup="dialog"
        onClick={() => menu.current?.showModal()}
        className="flex h-11 w-11 items-center"
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
          <path fill="currentColor" d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
        </svg>
      </button>
      <dialog
        ref={menu}
        aria-label={t("Menu")}
        className="fixed inset-0 m-auto max-h-[90dvh] w-full overflow-y-auto bg-[#1D1F71] py-8 shadow-lg backdrop:bg-black/50"
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).closest("a")) menu.current?.close();
        }}
      >
        <div className="flex justify-end px-8">
          <button
            type="button"
            aria-label={t("Close")}
            className="flex size-11 items-center justify-center"
            onClick={() => menu.current?.close()}
          >
            <CloseIcon fill="#fff" />
          </button>
        </div>
        <ul className="flex flex-col items-center gap-5 text-xl text-white">{children}</ul>
      </dialog>
    </div>
  );
}
