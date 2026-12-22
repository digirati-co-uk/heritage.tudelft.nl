export const TYPESENSE_COLLECTION_NAME = process.env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME || "production-manifests";

export type RouteSelection = {
  query?: string;
  scope?: string;
  refinementList?: Record<string, string[]>;
  range?: Record<string, string>;
  menu?: Record<string, string>;
  page?: number | string;
};

export function searchUrl(selection: RouteSelection) {
  const index = TYPESENSE_COLLECTION_NAME;
  const params = new URLSearchParams();

  if (selection.query) params.set(`${index}[query]`, selection.query);
  if (selection.scope) params.set(`${index}[scope]`, selection.scope);
  for (const [field, values] of Object.entries(selection.refinementList ?? {})) {
    values.forEach((value, position) => params.set(`${index}[refinementList][${field}][${position}]`, value));
  }
  if (selection.range?.year) params.set(`${index}[range][year]`, selection.range.year);

  if (selection.page && Number(selection.page) > 1) params.set(`${index}[page]`, String(selection.page));

  const queryString = params.toString();
  return queryString ? `/search?${queryString}` : "/search";
}
