import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test } from "node:test";
import { fullSummaryField, searchFacetFields } from "../../iiif/helpers/search-fields.js";
import { parseJsonLines } from "../search-indexing.mjs";

const exec = promisify(execFile);
const cli = fileURLToPath(new URL("../search-cli.ts", import.meta.url));
const port = process.env.DELFT_TEST_TYPESENSE_PORT;

test("search CLI reconciles complete builds against a disposable local collection", {
  skip: !port,
  timeout: 60_000,
}, async (t) => {
  assert.match(port, /^\d+$/);
  const root = await mkdtemp(join(tmpdir(), "delft-search-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = join(root, "static-site");
  const build = join(root, "iiif/build");
  const name = `delft-search-test-${randomUUID()}`;
  const apiKey = process.env.DELFT_TEST_TYPESENSE_KEY || "xyz";
  const endpoint = `http://127.0.0.1:${port}/collections/${name}`;
  const request = async (path = "", init = {}) => fetch(`${endpoint}${path}`, {
    ...init,
    headers: { "X-TYPESENSE-API-KEY": apiKey, "Content-Type": "application/json" },
  });
  const run = (...args) => exec(process.execPath, [cli, "index-manifests", "--silent", ...args], {
    cwd,
    env: {
      ...process.env,
      TYPESENSE_HOST: "127.0.0.1",
      TYPESENSE_PORT: port,
      TYPESENSE_PROTOCOL: "http",
      TYPESENSE_API_KEY: apiKey,
      TYPESENSE_COLLECTION_NAME: name,
    },
  });
  const write = async (base, path, body) => {
    await mkdir(dirname(join(base, path)), { recursive: true });
    await writeFile(join(base, path), body);
  };
  const writeBuild = async (records, mode = "full") => {
    const buildFiles = new Map();
    const manifests = records.filter(({ type }) => type === "Manifest");
    buildFiles.set("meta/search/manifests.schema.json", JSON.stringify({
      enable_nested_fields: true,
      fields: [
        ...searchFacetFields, fullSummaryField,
        { name: "slug", type: "string" },
        { name: "type", type: "string", facet: true },
        { name: "label", type: "string" },
        { name: "plaintext", type: "string", optional: true },
      ],
    }));
    buildFiles.set("meta/search/manifests.jsonl", records.map((record) => JSON.stringify(record)).join("\n"));
    buildFiles.set("manifests/collection.json", JSON.stringify({
      items: manifests.map(({ slug }) => ({ "hss:slug": slug })),
    }));
    for (const { slug } of records.filter(({ type }) => type === "Collection")) {
      buildFiles.set(`${slug}/collection.json`, JSON.stringify({ "hss:slug": slug, items: [] }));
    }
    const files = [];
    for (const [path, body] of buildFiles) {
      await write(build, path, body);
      files.push({ path, bytes: Buffer.byteLength(body), sha256: createHash("sha256").update(body).digest("hex") });
    }
    await write(build, "meta/build.json", JSON.stringify({
      mode, completedAt: new Date().toISOString(), resources: { manifests: manifests.length }, files,
    }));
  };
  const publicationsPath = ".contentlayer/generated/Publication/_index.json";
  const publications = ["en", "nl"].map((lang) => ({
    _id: `publications/${lang}/article.mdx`, id: "article", lang,
    title: lang === "en" ? "Article" : "Artikel",
  }));
  for (const { _id } of publications) await write(cwd, `content/${_id}`, "Fixture");
  await write(cwd, publicationsPath, JSON.stringify(publications));

  const manifest = (id) => ({ id, type: "Manifest", slug: `manifests/${id}`, label: id });
  const pool = Array.from({ length: 70 }, (_, i) => manifest(`object-${i}`));
  pool[2].label = "";
  const illustration = manifest("illustration");
  const archive = { id: "archive", type: "Collection", slug: "collections/archive", label: "Archive" };
  await writeBuild([...pool, illustration, archive]);
  assert.equal((await request()).status, 404);
  t.after(async () => { await request("", { method: "DELETE" }); });
  await run("--create-only");
  await assert.rejects(run("--create-only"), /already exists/);

  for (const id of ["en/article", "nl/article", "..", "with`punctuation"]) {
    const response = await request("/documents", {
      method: "POST",
      body: JSON.stringify({ id, type: "Publication", slug: "publications/article", label: "Stale" }),
    });
    assert.equal(response.status, 201);
  }
  const get = async (id) => request(`/documents/${encodeURIComponent(id)}`);
  assert.equal((await (await get(pool[2].id)).json()).label, "");
  const count = async () => (await (await request()).json()).num_documents;
  assert.deepEqual((await (await get("publications/article")).json()).full_label, { en: ["Article"], nl: ["Artikel"] });

  const updated = { ...pool[0], label: "Updated", plaintext: "Special bilingual metadata" };
  const next = [updated, ...pool.slice(2), { ...illustration, collections: ["collections/illustrations"] }];
  await writeBuild(next, "partial");
  await assert.rejects(run(), /completed full IIIF build/);
  await writeBuild(next);
  await write(build, "meta/search/manifests.jsonl", "");
  await assert.rejects(run(), /does not match meta\/build.json/);
  await writeBuild(next);
  await write(cwd, publicationsPath, "[]");
  await assert.rejects(run(), /do not match the publication sources/);
  await write(cwd, publicationsPath, JSON.stringify(publications));
  await writeBuild([updated]);
  await assert.rejects(run(), /Refusing to remove/);
  assert.equal(await count(), 77);
  assert.equal((await (await get(updated.id)).json()).label, pool[0].label);

  await writeBuild([{ ...updated, label: { invalid: true } }, ...next.slice(1)]);
  await assert.rejects(run(), /Skipped stale document cleanup/);
  assert.match((await run("--allow-errors")).stderr, /Skipped stale document cleanup/);
  assert.equal(await count(), 77);

  await writeBuild(next);
  const result = await run();
  assert.match(result.stdout, /removed 7 stale documents/);
  assert.equal(await count(), 70);
  const indexed = parseJsonLines(await (await request("/documents/export?include_fields=id")).text());
  for (const id of [pool[1].id, archive.id, illustration.id, "en/article", "nl/article", "..", "with`punctuation"]) {
    assert.ok(indexed.every((document) => document.id !== id), `Stale ID ${id}`);
  }
  const search = await request("/documents/search?q=bilingual&query_by=plaintext");
  assert.equal((await search.json()).hits[0].document.label, "Updated");
  assert.match((await run()).stdout, /removed 0 stale documents/);
});
