import { join } from "node:path";
import { fileSystemLoader, slotsPath } from "@/blocks/server";
import { directory } from "@/components/directory";
import { createNextRequestHandler } from "@page-blocks/next";
import { createScreenshotGenerator } from "@page-blocks/screenshots";
import type { NextRequest } from "next/server";
import { hasSafeSlotPath } from "./slot-path";

const handleRequest = createNextRequestHandler({
  loader: fileSystemLoader,
  directory,
  generateScreenshots: createScreenshotGenerator({
    host: "http://localhost:3000",
    target: join(process.cwd(), "public/blocks"),
    archivePath: "en/block-archive",
  }),
});

export async function handleEditorRequest(request: NextRequest) {
  const body = await request
    .clone()
    .json()
    .catch(() => null);
  if (!hasSafeSlotPath(slotsPath, body)) {
    return new Response(null, { status: 400 });
  }
  return handleRequest(request);
}
