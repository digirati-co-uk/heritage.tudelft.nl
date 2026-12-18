"use client";

import { usePathname, useRouter } from "@/i18n/navigation";
import { type ReactNode, type RefObject, createContext, useContext, useEffect, useRef } from "react";

type SearchTarget = {
  focus?: () => void;
  pending: boolean;
};

const Shortcut = createContext<RefObject<SearchTarget> | null>(null);

export function SearchShortcut({ children }: { children: ReactNode }) {
  const target = useRef<SearchTarget>({ pending: false });
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (path !== "/search") target.current.pending = false;
    function onKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        !event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== "k" ||
        (event.target instanceof HTMLElement && event.target.isContentEditable) ||
        document.querySelector("dialog[open]")
      )
        return;

      event.preventDefault();
      if (event.repeat) return;
      if (target.current.focus) {
        target.current.focus();
      } else {
        // The full search input mounts asynchronously after the index schema loads.
        target.current.pending = true;
        if (path !== "/search") router.push("/search");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [path, router]);

  return <Shortcut.Provider value={target}>{children}</Shortcut.Provider>;
}

export function useSearchShortcut(focus: () => void) {
  const target = useContext(Shortcut);
  useEffect(() => {
    if (!target) return;
    const search = target.current;
    search.focus = focus;
    if (search.pending) {
      search.pending = false;
      focus();
    }
    return () => {
      if (search.focus === focus) search.focus = undefined;
    };
  }, [target, focus]);
}
