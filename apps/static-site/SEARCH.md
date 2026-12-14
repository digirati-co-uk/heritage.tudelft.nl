# Search indexing

Typesense holds one document per searchable object, collection, exhibition or publication. Illustration-only objects and the illustrations collection are excluded. Objects that also belong to a public collection stay searchable through that collection. A bilingual publication has one `publications/<id>` document, with both titles, available summaries and text. Single-language publications stay searchable. IIIF metadata labels and values from every language feed full-text search alongside collection, object type and year facets.

## Run locally

Use Node 24 and run from the repository root. Start the local server and generate both inputs from the same checkout.

```sh
docker compose -f apps/static-site/docker-compose.typesense.yml up -d typesense
pnpm --filter @repo/iiif build
pnpm --filter static-site build:content

export TYPESENSE_HOST=127.0.0.1 TYPESENSE_PORT=8108 TYPESENSE_PROTOCOL=http
export TYPESENSE_API_KEY=xyz TYPESENSE_COLLECTION_NAME=delft-local-manifests
pnpm --filter static-site search:manifests --create-only
pnpm --filter static-site search:status
```

After regenerating the inputs, run `pnpm --filter static-site search:manifests` to update that collection. To use it from the local web app, set `NEXT_PUBLIC_TYPESENSE_HOST`, `NEXT_PUBLIC_TYPESENSE_PORT`, `NEXT_PUBLIC_TYPESENSE_PROTOCOL` and `NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME` to match, set `NEXT_PUBLIC_TYPESENSE_API_KEY` to a search-only key, and restart the dev server. Keep the indexing key server-side.

## Cleanup and recovery

The indexer verifies the full IIIF build marker, the checksums of the search inputs and collection files, the complete manifest list, and the generated publication list against its sources. It then compares the intended document IDs with a Typesense ID export. It refuses a run that would remove every existing ID or more than 10% of the previous collection size rounded up, capped at 100 deletions. New documents added in the same run do not raise the limit.

Stale IDs are removed only after Typesense confirms every upsert. Removed content, newly excluded illustrations and old `en/<id>` and `nl/<id>` publication records all use the same cleanup. If an import fails, successful upserts may already be visible. Fix the source or schema error and rerun with a complete build. `--allow-errors` returns success for a partial import and skips cleanup. If a deletion is interrupted, rerun against the same complete build to remove the remainder. Run one indexer per collection at a time. GitHub serializes production deploys and runs for each preview PR.

For a deliberate large removal, an incompatible schema or recovery from a damaged index, rebuild into a new collection.

1. Verify the source checkout and regenerate the inputs. Locally, set `TYPESENSE_COLLECTION_NAME` to a fresh name and run `pnpm --filter static-site search:manifests --create-only`. For hosted production, run **Build replacement search index** from the intended revision and copy the collection name from its job summary.
2. Check the document count and representative searches with the site's search-only key. Verify a removed record, a bilingual publication and a collection facet. A failed rebuild may leave a partially populated replacement. Retry under a fresh name after fixing the failure.
3. Set the GitHub repository variable `TYPESENSE_PRODUCTION_COLLECTION` to the verified replacement and run **Build and Deploy (production)** from the matching revision. Production indexing and preview fallback both use this variable, which defaults to `production-manifests`. Ensure the public key authorizes searches on the replacement before switching.
4. Keep the previous collection during verification. To roll back, restore the previous variable value and redeploy the corresponding revision.

## Pull request previews

`deploy-preview` deploys the preview site and IIIF data. Search uses the live production collection by default, so preview-only edits may be absent from results. For a same-repository PR, add `index-preview` alongside `deploy-preview` to index the preview data into `preview-manifests-<PR number>`. The workflow switches the preview to that collection after indexing and a search-only query both succeed. If opt-in indexing or its search check fails, the workflow log records the failure and the deployment uses production search. Debug deployments use production search.

If the standard public search key is scoped to production, set `TYPESENSE_PREVIEW_SEARCH_KEY` as a repository variable containing a search-only key for `preview-manifests-.*`. An opted-in preview collection can be removed after the PR and its preview are retired.

## Run the indexing tests

Run the helpers with `node --test apps/static-site/tests/search-indexing.test.mjs`. To run the CLI integration test, point it at a disposable local Typesense instance using its host port and test key. The test uses loopback and creates and removes a uniquely named collection.

```sh
DELFT_TEST_TYPESENSE_PORT=8108 DELFT_TEST_TYPESENSE_KEY=xyz \
  node --test apps/static-site/tests/search-cli.test.mjs
```
