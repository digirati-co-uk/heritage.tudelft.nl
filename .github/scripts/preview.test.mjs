import { strict as assert } from "node:assert";
import { test } from "node:test";
import { fingerprints, siteKey, reusableIIIF } from "./preview.mjs";

const inputs = ["pnpm-lock.yaml", "apps/iiif/helpers/a.js", "apps/iiif/manifests/x.json", "apps/static-site/src/page.tsx"];
function keys(path = "", node = "v24", alias = "preview-113") {
  return fingerprints([...inputs, path].filter(Boolean), node, alias, "site-113");
}

test("frontend changes keep IIIF and content changes keep the live frontend", () => {
  const initial = keys();
  const site = keys("apps/static-site/content/translations.mdx");
  const content = keys("apps/iiif/manifests/y.json");
  assert.equal(initial.iiif, site.iiif);
  assert.notEqual(initial.site, site.site);
  assert.equal(initial.site, content.site);
  assert.notEqual(initial.iiif, content.iiif);
});

test("shared code, dependencies, the runtime and preview origin invalidate both", () => {
  for (const updated of [keys("patches/a"), keys("apps/iiif/helpers/b.js"), keys("packages/ui/button"), keys("", "v25"), keys("", "v24", "preview-114")]) {
    assert.notEqual(updated.iiif, keys().iiif);
    assert.notEqual(updated.site, keys().site);
  }
});

test("site reuse also requires the same public URL and search settings", () => {
  const original = siteKey("app", "url", "production", "public");
  for (const changed of [
    siteKey("app", "cdn", "production", "public"),
    siteKey("app", "url", "preview", "public"),
    siteKey("app", "url", "production", "rotated"),
  ]) assert.notEqual(changed, original);
});

test("missing, stale and partial deployments take the full path", async () => {
  const marker = { id: "current", build: "other" };
  assert.equal(await reusableIIIF(undefined, "current", false), false);
  assert.equal(await reusableIIIF(marker, "stale", false), false);
  assert.equal(await reusableIIIF(marker, "current", false), true);
  assert.equal(await reusableIIIF(marker, "current", true, "missing"), false);
});
