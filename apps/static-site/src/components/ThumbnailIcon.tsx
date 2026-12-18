// A shared set of 24px outlines. Use the untranslated result type so switching
// languages never changes the symbol. The adjacent category label supplies the text.
const icons = {
  publication: "M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14M5 9h4m-4 4h4m6-4h4m-4 4h4",
  collection: "m12 2 10 5-10 5L2 7l10-5Zm-10 10 10 5 10-5M2 17l10 5 10-5",
  exhibition: "M2 6h20v12H2zM7 6v12M17 6v12M9 14l2-3 2 2 2-3",
  image: "M3 4h18v16H3zM3 16l5-5 5 5m-2-2 3-3 7 7M15 8h.01",
};

export function iconFor(type: string): keyof typeof icons {
  switch (type) {
    case "Publication":
      return "publication";
    case "Collection":
      return "collection";
    case "Exhibition":
      return "exhibition";
    default:
      return "image";
  }
}

export function ThumbnailIcon({ type, className }: { type: string; className: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[iconFor(type)]} />
    </svg>
  );
}
