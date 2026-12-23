import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { readCompleteIIIFIndex } from "../../apps/static-site/search-indexing.mjs";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const directory = "apps/iiif/build";

// Fingerprint the actual merge tree. Comparing only the last commit misses
// force pushes, failed deployments, changes to the base branch and reverts.
export function fingerprints(tree, node, iiif, site) {
  const common = [node, iiif, ...tree.filter((p) => !p.startsWith("apps/"))];
  return {
    iiif: digest(JSON.stringify([...common, ...tree.filter((p) => p.startsWith("apps/iiif/"))])),
    site: digest(JSON.stringify([...common, site, ...tree.filter((p) =>
      p.startsWith("apps/static-site/") || p.startsWith("apps/iiif/helpers/")
    )])),
  };
}

function keys() {
  const files = execFileSync("git", ["ls-tree", "-rz", "HEAD"], { maxBuffer: 32 * 1024 * 1024 })
    .toString().split("\0").filter(Boolean).map((row) => {
      const tab = row.indexOf("\t");
      return row.slice(tab + 1) + "\0" + row.slice(0, tab);
    });
  return fingerprints(files, process.version, process.env.IIIF_PREVIEW_URL, process.env.SITE_URL);
}

export function siteKey(site, url, collection, key) {
  return digest(JSON.stringify([site, url, collection, key]));
}

async function loadMarker(url) {
  try {
    const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (response.ok) return await response.json();
  } catch {
    // Missing, expired or malformed deployments must be rebuilt.
  }
}

export async function reusableIIIF(marker, id, search, path = directory) {
  if (marker?.id !== id) return false;
  if (!search) return true;
  try {
    // Only restore the subset needed by Typesense. Bind it to this exact deploy.
    if (marker.build !== digest(readFileSync(path + "/meta/build.json"))) return false;
    await readCompleteIIIFIndex(path);
    return true;
  } catch {
    return false;
  }
}

function output(name, value) {
  console.log(name, value);
  appendFileSync(process.env.GITHUB_OUTPUT, name + "=" + value + "\n");
}

async function main(command) {
  const { iiif, site } = keys();
  const env = process.env;
  if (command === "plan") {
    const [data, frontend] = await Promise.all([
      loadMarker(env.IIIF_PREVIEW_URL + "/meta/preview.json"),
      loadMarker(env.SITE_URL + "/hss-preview.json"),
    ]);
    output("iiif", iiif);
    output("site", site);
    output("published", data?.id === iiif);
    output("previous", /^[a-f0-9]{64}$/.test(frontend?.id) ? frontend.id : "");
  } else if (command === "reuse") {
    const marker = await loadMarker(env.IIIF_PREVIEW_URL + "/meta/preview.json");
    output("reuse", await reusableIIIF(marker, iiif, env.INDEX_PREVIEW === "true"));
  } else if (command === "stamp") {
    const build = digest(readFileSync(directory + "/meta/build.json"));
    writeFileSync(directory + "/meta/preview.json", JSON.stringify({ id: iiif, build }));
  } else if (command === "site") {
    const id = siteKey(site, env.NEXT_PUBLIC_IIIF_URL, env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME, env.NEXT_PUBLIC_TYPESENSE_API_KEY);
    output("reuse", id === env.PREVIOUS_SITE);
    writeFileSync("apps/static-site/public/hss-preview.json", JSON.stringify({ id }));
  } else {
    throw new Error("Unknown preview command");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main(process.argv[2]);
}
