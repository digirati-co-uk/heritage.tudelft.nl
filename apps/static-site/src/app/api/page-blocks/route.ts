import type { NextRequest } from "next/server";

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 404 });
  }

  const { handleEditorRequest } = await import("./editor");
  return handleEditorRequest(request);
}
