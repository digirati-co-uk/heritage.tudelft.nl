import type { ReactNode } from "react";
import { twMerge } from "tailwind-merge";

export function CardGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={twMerge("grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0", className)}
    >
      {children}
    </div>
  );
}
