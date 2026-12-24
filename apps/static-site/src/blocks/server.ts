import { join } from "node:path";
import { cwd } from "node:process";
import { createFileSystemLoader } from "@page-blocks/file-system";

export const slotsPath = join(cwd(), "slots");

export const fileSystemLoader = createFileSystemLoader({
  path: slotsPath,
  contexts: ["locale", "publication", "exhibition", "manifest", "page", "collection", "canvas", "article"],
});
