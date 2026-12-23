// Turbopack does not run the Contentlayer webpack plugin. Start Next in
// parallel with the watcher but hold requests until its imports exist.
export async function register() {
  if (process.env.NODE_ENV === "development" && process.env.NEXT_RUNTIME === "nodejs") {
    const { existsSync } = await import("node:fs");
    const deadline = Date.now() + 120_000;
    while (!existsSync(".contentlayer/generated/index.mjs")) {
      if (Date.now() >= deadline) throw new Error("Contentlayer did not generate its index within two minutes.");
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
