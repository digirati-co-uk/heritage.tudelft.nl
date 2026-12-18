#!/usr/bin/env node

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { cwd, exit } from "node:process";
import chalk from "chalk";
import cliProgress from "cli-progress";
import { Command } from "commander";
import Typesense, { Errors } from "typesense";
import type { CollectionFieldSchema } from "typesense/lib/Typesense/Collection.js";
import type { CollectionCreateSchema } from "typesense/lib/Typesense/Collections.js";
import type { ImportResponse } from "typesense/lib/Typesense/Documents.js";
import { fullSummaryField, searchFacetFields } from "../iiif/helpers/search-fields.js";
import {
  createCollectionParents,
  documentIds,
  parseJsonLines,
  planStaleDocuments,
  prepareManifestDocuments,
  preparePublicationDocuments,
  readCompleteIIIFIndex,
  readCompletePublications,
} from "./search-indexing.mjs";
import exhibitionCollections from "./src/exhibition-collections.json" with { type: "json" };

const IIIF_DIRECTORY = resolve(cwd(), "../iiif/build");
const IIIF_SOURCE_DIRECTORY = resolve(cwd(), "../iiif");
const LOCK_FILE_PATH = resolve(cwd(), "search-lock.yaml");

// Environment configuration
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY || "xyz";
const TYPESENSE_HOST = process.env.TYPESENSE_HOST || "localhost";
const TYPESENSE_PORT = process.env.TYPESENSE_PORT
  ? Number.parseInt(process.env.TYPESENSE_PORT)
  : 8108;
const TYPESENSE_PROTOCOL = process.env.TYPESENSE_PROTOCOL || "http";
const MANIFESTS_INDEX_NAME =
  process.env.TYPESENSE_COLLECTION_NAME || "manifests";
const CACHE_INDEX_NAME =
  process.env.TYPESENSE_CACHE_COLLECTION_NAME || "search-cache";

export const typesenseServerConfig = {
  apiKey: TYPESENSE_API_KEY,
  nodes: [
    {
      host: TYPESENSE_HOST,
      port: TYPESENSE_PORT,
      protocol: TYPESENSE_PROTOCOL,
    },
  ],
  connectionTimeoutSeconds: 10,
};

const client = new Typesense.Client(typesenseServerConfig);

interface Logger {
  info: (message: string) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  warn: (message: string) => void;
  debug: (message: string) => void;
}

function createLogger(isCI = false): Logger {
  if (isCI) {
    return {
      info: (msg) => console.log(msg),
      success: (msg) => console.log(`✓ ${msg}`),
      error: (msg) => console.error(`✗ ${msg}`),
      warn: (msg) => console.warn(`⚠ ${msg}`),
      debug: (msg) => console.log(`• ${msg}`),
    };
  }

  return {
    info: (msg) => console.log(chalk.blue(msg)),
    success: (msg) => console.log(chalk.green(`✓ ${msg}`)),
    error: (msg) => console.error(chalk.red(`✗ ${msg}`)),
    warn: (msg) => console.warn(chalk.yellow(`⚠ ${msg}`)),
    debug: (msg) => console.log(chalk.gray(`• ${msg}`)),
  };
}

const indexedFields = [...searchFacetFields, fullSummaryField];

function fieldMatches(
  actual: CollectionFieldSchema | undefined,
  expected: (typeof indexedFields)[number],
) {
  return (
    actual?.type === expected.type &&
    Boolean(actual.facet) === Boolean("facet" in expected && expected.facet) &&
    (actual.index !== false) === (!("index" in expected) || expected.index !== false)
  );
}

async function indexManifests(options: {
  createOnly?: boolean;
  allowErrors?: boolean;
  silent?: boolean;
}): Promise<void> {
  const logger = createLogger(options.silent);

  if (!/^[a-zA-Z0-9_-]+$/.test(MANIFESTS_INDEX_NAME)) {
    throw new Error("Search collection names must contain only letters, digits, hyphens or underscores.");
  }
  if (options.createOnly && options.allowErrors) {
    throw new Error("A replacement collection requires every document to import successfully.");
  }
  logger.info("Starting manifest indexing...");

  const [input, publications] = await Promise.all([
    readCompleteIIIFIndex(IIIF_DIRECTORY),
    readCompletePublications(cwd()),
  ]);
  const { records, collections: generatedCollections } = input;
  const schema: CollectionCreateSchema = input.schema;
  const generatedFields = indexedFields.map((field) => {
    const generated = schema.fields?.find(({ name }) => name === field.name);
    if (!generated || !fieldMatches(generated, field)) {
      throw new Error(
        `The generated search schema is missing or has an incompatible '${field.name}' field. Regenerate the IIIF search files.`,
      );
    }
    return generated;
  });

  const parents = createCollectionParents(records, generatedCollections);
  const { documents } = prepareManifestDocuments(records, parents, exhibitionCollections);
  const allDocuments = [...documents, ...preparePublicationDocuments(publications, parents, records)];
  if (!documents.length) throw new Error("The IIIF build produced no searchable documents.");
  const expectedIds = documentIds(allDocuments);

  const currentSchema = await client.collections(MANIFESTS_INDEX_NAME).retrieve().catch((error) => {
    if (error instanceof Errors.ObjectNotFound) return undefined;
    throw error;
  });
  if (currentSchema && options.createOnly) {
    throw new Error(`Collection '${MANIFESTS_INDEX_NAME}' already exists. Choose a new name for the rebuild.`);
  }
  // Use the physical collection throughout the run, including when invoked through an alias.
  const collection = client.collections(currentSchema?.name ?? MANIFESTS_INDEX_NAME);
  let staleIds: string[] = [];
  if (!currentSchema) {
    logger.info(`Creating collection '${MANIFESTS_INDEX_NAME}'`);
    await client.collections().create({ ...schema, name: MANIFESTS_INDEX_NAME });
  } else {
    const exported = await collection.documents().export({ include_fields: "id" });
    const indexedIds = documentIds(parseJsonLines(exported));
    if (indexedIds.size !== currentSchema.num_documents) {
      throw new Error("The Typesense document export differs from the collection count. Retry after other indexing finishes.");
    }
    staleIds = planStaleDocuments(indexedIds, expectedIds);

    const missingFields: CollectionFieldSchema[] = [];
    for (const field of indexedFields) {
      const currentField = currentSchema.fields?.find(({ name }) => name === field.name);
      if (currentField && !fieldMatches(currentField, field)) {
        throw new Error(
          `Typesense field '${field.name}' has an incompatible schema. Rebuild into a new collection with --create-only.`,
        );
      }
    }
    for (const field of generatedFields) {
      if (!currentSchema.fields?.some(({ name }) => name === field.name)) {
        missingFields.push({ ...field, optional: true });
      }
    }
    if (missingFields.length) {
      logger.info(`Adding search fields to '${MANIFESTS_INDEX_NAME}'`);
      await collection.update({ fields: missingFields });
    }
  }

  let results: ImportResponse[];
  try {
    results = await collection.documents().import(allDocuments, {
      action: "upsert",
      dirty_values: "reject",
    });
  } catch (error) {
    if (!(error instanceof Errors.ImportError) || !Array.isArray(error.importResults)) throw error;
    results = error.importResults;
  }
  if (results.length !== allDocuments.length || results.some(({ success }) => typeof success !== "boolean")) {
    throw new Error("Typesense did not confirm the outcome of every document import.");
  }
  let failures = 0;
  for (const [index, result] of results.entries()) {
    if (!result.success) {
      failures++;
      logger.error(`Failed to import ${allDocuments[index].slug}: ${result.error}`);
    }
  }
  if (failures) {
    const message = `${failures} document imports failed. Skipped stale document cleanup.`;
    if (!options.allowErrors) throw new Error(message);
    logger.warn(message);
    return;
  }

  // Dot segments would be normalized by the HTTP client, so use an exact filter for those two IDs.
  let removed = 0;
  for (const id of staleIds) {
    if (id === "." || id === "..") {
      const result = await collection.documents().delete({ filter_by: `id:=\`${id}\`` });
      removed += result.num_deleted;
    } else {
      try {
        await collection.documents(encodeURIComponent(id)).delete();
        removed++;
      } catch (error) {
        if (!(error instanceof Errors.ObjectNotFound)) throw error;
      }
    }
  }
  logger.success(
    `Imported ${allDocuments.length} documents into '${MANIFESTS_INDEX_NAME}' and removed ${removed} stale documents`,
  );
}

async function showStatus(options: { silent?: boolean }): Promise<void> {
  const logger = createLogger(options.silent);

  try {
    const collections = await client.collections().retrieve();

    logger.info("Typesense Collections Status:");
    logger.info(`Host: ${TYPESENSE_HOST}:${TYPESENSE_PORT}`);
    logger.info("");

    for (const collection of collections) {
      const stats = await client.collections(collection.name).retrieve();
      logger.info(`${collection.name}: ${stats.num_documents} documents`);
    }
  } catch (error) {
    logger.error(`Failed to get status: ${error}`);
    exit(1);
  }
}

async function importCanvasData(options: {
  manifest: string;
  url?: string;
  file?: string;
  silent?: boolean;
  pretty?: boolean;
}) {
  const logger = createLogger(options.silent);

  let resultsObject = null;

  const filePath = join(IIIF_SOURCE_DIRECTORY, options.manifest);
  if (!existsSync(filePath)) {
    logger.error(`File ${filePath} does not exist`);
    exit(1);
  }

  if (options.url) {
    const indexFile = await fetch(options.url).then((r) => r.json());
    resultsObject = indexFile.result || indexFile; // support either.
  }

  if (options.file) {
    const fileContent = await readFile(options.file, "utf8");
    const results = JSON.parse(fileContent);
    resultsObject = results.result || results;
  }

  if (!resultsObject) {
    logger.error("No results found");
    exit(1);
  }

  console.log(Object.keys(resultsObject));

  if (!resultsObject.canvases) {
    logger.error("No canvases found in results");
    exit(1);
  }

  // manifests/collective-access/objects/81838beb-788e-4f41-820c-cecae2746733.json
  const canvasesDirectory = join(
    filePath.slice(0, filePath.length - ".json".length),
    "canvases",
  );

  // Make the canvases directory.
  await mkdir(canvasesDirectory, { recursive: true });

  const progressBar = options.silent
    ? null
    : new cliProgress.SingleBar({
        format: `Indexing |${chalk.cyan("{bar}")}| {percentage}% | {value}/{total} manifests`,
        barCompleteChar: "\u2588",
        barIncompleteChar: "\u2591",
        hideCursor: true,
      });

  if (!options.silent) {
    progressBar?.start(resultsObject.canvases.length, 0);
  }

  for (let i = 0; i < resultsObject.canvases.length; i++) {
    const canvasIdx = i;
    const canvas = resultsObject.canvases[i];
    await mkdir(join(canvasesDirectory, `${canvasIdx}`), { recursive: true });
    await writeFile(
      join(canvasesDirectory, `${canvasIdx}/ocr.json`),
      JSON.stringify(canvas, null, options.pretty ? 2 : undefined),
    );
    if (!options.silent) {
      progressBar?.increment();
    }
  }

  if (!options.silent) {
    progressBar?.stop();
  }

  logger.success(`Imported ${resultsObject.canvases.length} canvases`);
}

// CLI Setup
const program = new Command();

program
  .name("search-cli")
  .description("Heritage TU Delft Search Indexing CLI")
  .version("1.0.0");

program
  .command("index-manifests")
  .description("Index manifests and publications into Typesense")
  .option("--create-only", "Build into a new collection and fail if the target already exists", false)
  .option(
    "--allow-errors",
    "Allow partial import success and skip stale document cleanup if any document fails",
    false,
  )
  .option("--silent", "Run in CI mode with minimal output", false)
  .action(async (options) => {
    try {
      await indexManifests(options);
      exit(0);
    } catch (error) {
      console.error(chalk.red(`Error: ${error}`));
      exit(1);
    }
  });

program
  .command("status")
  .description("Show indexing status and collection information")
  .option("--silent", "Run in CI mode with minimal output", false)
  .action(async (options) => {
    try {
      await showStatus(options);
      exit(0);
    } catch (error) {
      console.error(chalk.red(`Error: ${error}`));
      exit(1);
    }
  });

program
  .command("import <manifest>")
  .description("Import canvas OCR from a JSON file")
  .option("--url <url>", "URL to the JSON file")
  .option("--file <file>", "Path to the JSON file")
  .option("--silent", "Run in CI mode with minimal output", false)
  .option("--pretty", "Pretty print the output", false)
  .action(async (manifest, options) => {
    try {
      await importCanvasData({ manifest, ...options });
      exit(0);
    } catch (error) {
      console.error(chalk.red(`Error: ${error}`));
      exit(1);
    }
  });

program
  .command("clean")
  .description("Clean up lock file and cache collection")
  .option("--silent", "Run in CI mode with minimal output", false)
  .action(async (options) => {
    const logger = createLogger(options.silent);

    try {
      // Delete cache collection
      try {
        await client.collections(CACHE_INDEX_NAME).delete();
        logger.success(`Deleted cache collection '${CACHE_INDEX_NAME}'`);
      } catch (error) {
        logger.debug(`Cache collection '${CACHE_INDEX_NAME}' not found`);
      }

      // Delete lock file
      if (existsSync(LOCK_FILE_PATH)) {
        await readFile(LOCK_FILE_PATH); // Check if readable
        // Note: We're not actually deleting the file since it might contain important data
        logger.info(`Lock file exists at: ${LOCK_FILE_PATH}`);
        logger.info(
          "To reset lock file, delete it manually and run indexing again",
        );
      } else {
        logger.info("No lock file found");
      }

      exit(0);
    } catch (error) {
      console.error(chalk.red(`Error: ${error}`));
      exit(1);
    }
  });

// Handle unhandled errors
process.on("unhandledRejection", (error) => {
  console.error(chalk.red(`Unhandled error: ${error}`));
  exit(1);
});

// Parse CLI arguments
program.parse();
