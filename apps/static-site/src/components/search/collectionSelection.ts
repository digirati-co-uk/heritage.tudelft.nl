// Hierarchical collection selection.
//
// The selected set is always kept "complete": a selected collection implies every descendant is selected,
// and a collection whose children are all selected is selected itself. Results, the URL and the facet panel
// all use this complete set; chips show only the top-most selected collections.

type TreeNode = { slug: string; children: TreeNode[] };

export type CollectionGraph = {
  children: ReadonlyMap<string, readonly string[]>;
  parents: ReadonlyMap<string, readonly string[]>;
  /** Depth-first position of each collection, used to keep chips and URLs stable. */
  order: ReadonlyMap<string, number>;
};

export type SelectionState = "all" | "some" | "none";

export function collectionGraph(roots: readonly TreeNode[]): CollectionGraph {
  const children = new Map<string, string[]>();
  const parents = new Map<string, string[]>();
  const order = new Map<string, number>();
  const add = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (!list) map.set(key, [value]);
    else if (!list.includes(value)) list.push(value);
  };

  // The same collection may appear under several parents, so every occurrence contributes edges.
  function visit(node: TreeNode, path: readonly string[]) {
    if (path.includes(node.slug)) return;
    if (!order.has(node.slug)) order.set(node.slug, order.size);
    for (const child of node.children) {
      if (child.slug === node.slug || path.includes(child.slug)) continue;
      add(children, node.slug, child.slug);
      add(parents, child.slug, node.slug);
      visit(child, [...path, node.slug]);
    }
  }
  for (const root of roots) visit(root, []);
  return { children, parents, order };
}

function walk(map: ReadonlyMap<string, readonly string[]>, start: Iterable<string>) {
  const found = new Set<string>();
  const queue = [...start];
  while (queue.length) {
    for (const next of map.get(queue.pop() as string) ?? []) {
      if (found.has(next)) continue;
      found.add(next);
      queue.push(next);
    }
  }
  return found;
}

export const descendantsOf = (graph: CollectionGraph, slug: string) => walk(graph.children, [slug]);
export const ancestorsOf = (graph: CollectionGraph, slugs: Iterable<string>) => walk(graph.parents, slugs);

function sorted(graph: CollectionGraph, selected: Iterable<string>) {
  const position = (slug: string) => graph.order.get(slug) ?? Number.MAX_SAFE_INTEGER;
  return [...new Set(selected)].sort((a, b) => position(a) - position(b) || a.localeCompare(b));
}

/** Adds parents whose children are now all selected, repeating upwards. */
function complete(graph: CollectionGraph, selected: Set<string>, blocked: ReadonlySet<string> = new Set()) {
  const queue = [...ancestorsOf(graph, selected)].filter((slug) => !selected.has(slug));
  let changed = true;
  while (changed) {
    changed = false;
    for (const slug of queue) {
      if (selected.has(slug) || blocked.has(slug)) continue;
      const children = graph.children.get(slug) ?? [];
      if (children.length && children.every((child) => selected.has(child))) {
        selected.add(slug);
        changed = true;
      }
    }
  }
  return selected;
}

/** Turns any selection (for example from a shared URL) into the complete set. */
export function normalizeSelection(graph: CollectionGraph, selected: Iterable<string>): string[] {
  const next = new Set(selected);
  for (const slug of [...next]) for (const descendant of descendantsOf(graph, slug)) next.add(descendant);
  return sorted(graph, complete(graph, next));
}

export function selectionState(graph: CollectionGraph, selected: ReadonlySet<string>, slug: string): SelectionState {
  if (selected.has(slug)) return "all";
  for (const descendant of descendantsOf(graph, slug)) if (selected.has(descendant)) return "some";
  return "none";
}

export function selectCollection(graph: CollectionGraph, selected: Iterable<string>, slug: string): string[] {
  return normalizeSelection(graph, [...selected, slug]);
}

export function deselectCollection(graph: CollectionGraph, selected: Iterable<string>, slug: string): string[] {
  const removed = new Set([slug, ...descendantsOf(graph, slug)]);
  // Every collection containing a removed one is now only partly selected.
  const partial = ancestorsOf(graph, removed);
  const next = new Set([...selected].filter((value) => !removed.has(value) && !partial.has(value)));
  return sorted(graph, complete(graph, next, partial));
}

/** Checking a partly selected collection selects all of it; checking a selected one clears it. */
export function toggleCollection(graph: CollectionGraph, selected: Iterable<string>, slug: string): string[] {
  const current = new Set(selected);
  return current.has(slug) ? deselectCollection(graph, current, slug) : selectCollection(graph, current, slug);
}

/** The top-most selected collections: one chip stands for a selected collection and everything below it. */
export function selectionChips(graph: CollectionGraph, selected: Iterable<string>): string[] {
  const current = new Set(selected);
  return sorted(
    graph,
    [...current].filter((slug) => !(graph.parents.get(slug) ?? []).some((parent) => current.has(parent))),
  );
}

export function sameSelection(a: readonly string[] = [], b: readonly string[] = []) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}
