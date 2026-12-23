import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";
import { SearchIcon } from "./SearchControls";
import { SearchTrigger } from "./SearchProvider";

/** A labelled way into the search from the page itself. It opens the same search as the header button. */
export function SearchAction({
  onImage = false,
  className,
  children,
}: {
  onImage?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <SearchTrigger
      className={twMerge(
        "inline-flex min-h-12 items-center gap-3 px-5 py-2 text-start text-lg font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none",
        onImage
          ? "bg-white text-black hover:bg-gray-200 focus-visible:outline-white"
          : "bg-[#1d1f71] text-white hover:bg-[#2c2f96] focus-visible:outline-[#1d1f71]",
        className,
      )}
    >
      <SearchIcon name="search" className="size-5 shrink-0" />
      {children}
    </SearchTrigger>
  );
}
