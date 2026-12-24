import { lstatSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

// The file-system loader builds new paths from matches instead of a slot ID.
const name = z.string().regex(/^[\w-]+$/);
const newSlot = z.object({
  slot: name,
  matches: z.array(
    z.union([
      z.object({ id: name, type: z.literal("exact"), value: z.string() }),
      z.object({ id: name, type: z.enum(["all", "none"]) }),
    ]),
  ),
});

function isSlotPath(root: string, path: string) {
  if (!path.endsWith(".json")) return false;
  let current = root;
  for (const part of path.split("/")) {
    if (!part || part === "." || part === ".." || part.includes("\\") || part.includes("\0")) return false;
    if (part.includes(":") && !/^@[\w-]+:(all|none)$/.test(part)) return false;
    current = join(current, part);
    if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  }
  return true;
}

export function hasSafeSlotPath(root: string, body: unknown) {
  if (!body || typeof body !== "object" || !("type" in body)) return false;
  if (body.type === "create-slot") {
    const parsed = newSlot.safeParse(body);
    if (!parsed.success) return false;
    const { slot, matches } = parsed.data;
    const parts = matches.map((match) =>
      match.type === "exact" ? `@${match.id}/${match.value}` : `@${match.id}:${match.type}`,
    );
    return isSlotPath(root, [...parts, `${slot}.json`].join("/"));
  }

  if (!("slotId" in body)) {
    return (
      body.type === "request-slots" ||
      body.type === "query-context-values" ||
      body.type === "query-sub-context" ||
      body.type === "query-sub-context-blocks" ||
      body.type === "generate-screenshots"
    );
  }
  let id = body.slotId;
  if ("parent" in body && body.parent) {
    // Inner slots use a plain name. The parent identifies the file.
    if (body.type === "update-slot" || body.type === "delete-slot" || body.type === "update-slot-options") return false;
    if (!name.safeParse(id).success || typeof body.parent !== "object" || !("slotId" in body.parent)) return false;
    id = body.parent.slotId;
  }
  return typeof id === "string" && isSlotPath(root, Buffer.from(id, "base64").toString("utf8"));
}
