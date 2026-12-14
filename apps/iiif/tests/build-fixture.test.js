import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { open } from "sqlite";
import sqlite3 from "sqlite3";
import * as config from "../iiif.config.js";

const exec = promisify(execFile);
test("cold and warm IIIF builds publish normalized labels and fresh metadata", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "delft-iiif-"));
  const json = (path) =>
    readFile(join(cwd, "build", path), "utf8").then(JSON.parse);
  try {
    const source = "content/objects";
    const ocrPath = "demo/canvases/0/ocr.json";
    await mkdir(join(cwd, source, "demo/canvases/0"), { recursive: true });
    const manifestFixture = {
      "@context": "http://iiif.io/api/presentation/3/context.json",
      id: "https://example.org/demo",
      type: "Manifest",
      label: {},
      metadata: [
        {
          label: { nl: ["Titel"] },
          value: { en: ["Demo"], nl: ["Voorbeeld"] },
        },
        {
          label: { en: ["Object name"] },
          value: { en: ["Painting"] },
        },
        {
          label: { nl: ["Formaat"] },
          value: { nl: ["Afbeelding"] },
        },
        {
          label: { nl: ["Datering"] },
          value: { nl: ["1850 – 1875"] },
        },
      ],
      thumbnail: [
        {
          id: "https://example.org/image.jpg",
          type: "Image",
          width: 500,
          height: 500,
        },
      ],
      items: [
        {
          id: "https://example.org/demo/canvas/1",
          type: "Canvas",
          width: 500,
          height: 500,
          items: [],
        },
      ],
    };
    await writeFile(
      join(cwd, source, "demo.json"),
      JSON.stringify(manifestFixture),
    );
    await writeFile(
      join(cwd, source, "removed.json"),
      JSON.stringify({
        ...manifestFixture,
        id: "https://example.org/removed",
        label: { en: ["Removed"] },
        items: [],
      }),
    );
    await writeFile(
      join(cwd, source, "demo/schema.json"),
      JSON.stringify({ identifier: "demo" }),
    );
    const writeOcr = (text) =>
      writeFile(join(cwd, source, ocrPath), JSON.stringify({ text }));
    await writeOcr("Initial OCR");
    await writeFile(
      join(cwd, ".iiifrc.yml"),
      JSON.stringify({
        ...config,
        collections: {
          index: { label: config.collections?.index?.label },
        },
        server: { url: "https://example.org/iiif" },
        stores: {
          local: {
            type: "iiif-json",
            path: "./content",
            destination: "manifests",
            subFiles: true,
            pattern: "**/*.json",
          },
        },
      }),
    );
    const cli = fileURLToPath(
      new URL("./index.js", import.meta.resolve("iiif-hss/library")),
    );
    const build = () =>
      exec(
        process.execPath,
        [
          cli,
          "build",
          "--out",
          "./build",
          "--scripts",
          fileURLToPath(new URL("../scripts", import.meta.url)),
        ],
        { cwd },
      );
    const databaseLabels = async () => {
      const db = await open({
        filename: join(cwd, "build/meta/manifests.db"),
        driver: sqlite3.Database,
        mode: sqlite3.OPEN_READONLY,
      });
      try {
        return await db.all("SELECT slug, label FROM manifests ORDER BY slug");
      } finally {
        await db.close();
      }
    };
    const assertLabels = async () => {
      const label = { en: ["Demo"], nl: ["Voorbeeld"] };
      assert.deepEqual(
        (await json("manifests/demo/manifest.json")).label,
        label,
      );
      assert.deepEqual(
        (await json("manifests/demo/meta.json")).intlLabel,
        label,
      );
      const jsonl = await readFile(
        join(cwd, "build/meta/search/manifests.jsonl"),
        "utf8",
      );
      const record = jsonl
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
        .find((entry) => entry.slug === "manifests/demo");
      assert.equal(record?.label, "Demo");
      assert.deepEqual(record.full_label, label);
      assert.equal(record.pageType, "Object");
      assert.deepEqual(record.objectType, ["Painting", "Afbeelding"]);
      assert.equal(record.year, 1850);
    };

    await build();
    await assertLabels();
    const meta = await json("manifests/demo/meta.json");
    const search = await json("manifests/demo/search-record.json");
    assert.equal(meta.thumbnail.id, "https://example.org/image.jpg");
    assert.equal(meta["hss:runtime"].saveToDisk, true);
    assert.equal(search.record.thumbnail, meta.thumbnail.id);
    assert.equal(search.record.identifier, "demo");
    const schema = await json("meta/search/manifests.schema.json");
    assert.ok(schema.fields.find((field) => field.name === "identifier"));
    for (const [name, type] of Object.entries({
      pageType: "string",
      objectType: "string[]",
      year: "int32",
      collectionSlugs: "string[]",
    })) {
      assert.deepEqual(schema.fields.find((field) => field.name === name), {
        name, type, facet: true, optional: true,
      });
    }
    const manifest = await json("manifests/demo/manifest.json");
    assert.ok(
      manifest.seeAlso.some((item) => item.id.endsWith("/schema.json")),
    );
    assert.equal((await json("meta/build.json")).mode, "full");
    assert.deepEqual(await json(`manifests/${ocrPath}`), {
      text: "Initial OCR",
    });
    assert.deepEqual(await databaseLabels(), [
      { slug: "manifests/demo", label: "Demo" },
      { slug: "manifests/removed", label: "Removed" },
    ]);

    await rm(join(cwd, source, "removed.json"));
    await writeOcr("Corrected OCR");
    await build();
    await assertLabels();
    assert.deepEqual(await json(`manifests/${ocrPath}`), {
      text: "Corrected OCR",
    });
    assert.deepEqual(await databaseLabels(), [
      { slug: "manifests/demo", label: "Demo" },
    ]);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
