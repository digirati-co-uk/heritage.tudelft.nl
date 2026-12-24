import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 404 });
  }

  const { searchBoxes } = await import("./search");
  return searchBoxes(request);
}
