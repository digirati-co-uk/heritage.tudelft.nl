import { strict as assert } from "node:assert";
import { test } from "node:test";

test("only the initial local dev menu waits for HSS to publish", async (t) => {
  const original = { ...process.env };
  t.after(() => {
    process.env = original;
  });
  process.env.NODE_ENV = "development";
  process.env.IIIF_URL = "http://localhost:7111";
  const { loadCollection } = await import("../src/iiif.ts");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([url, options]);
    if (calls.length === 2) return Response.json({ type: "Collection", items: [] });
    return new Response(null, { status: 404 });
  });
  assert.equal((await loadCollection("featured")).collection.type, "Collection");
  assert.equal(calls.length, 2);
  assert.ok(calls[0][1].signal);
  assert.equal((await loadCollection("featured")).collection, null);
  assert.equal((await loadCollection("missing")).collection, null);
  process.env.NODE_ENV = "production";
  assert.equal((await loadCollection("collections/site")).collection, null);
  assert.equal(calls.length, 5);
  assert.ok(calls.slice(2).every(([, options]) => !options.signal));
});
