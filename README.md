<h1 align="center">
  Delft Static Site Generator
</h1>

## 💫 About

Source code for the special collections and academic heritage website of Delft University of Technology Library in the Netherlands. This website provides access to digital collections, exhibitions and publications, and is powered by the standards of the International Image Interoperability Framework (IIIF).

## 🚀 Developing locally

1.  **Dependancies**

    [pnpm](https://pnpm.io/installation)

    pnpm is a fast javascript package manager similar (and compatible) with npm.

    ```sh
    curl -fsSL https://get.pnpm.io/install.sh | sh -
    ```

2.  **Start developing.**

    From the root of the project, install the latest project dependencies:

    ```sh
    pnpm install
    ```

    Then run a first build to create the IIIF output and the static site:

    ```sh
    pnpm run build
    ```

    The IIIF pipeline and the website build separately. Delft-owned build
    scripts live in `apps/iiif/scripts`, and `builtInScripts` in
    `apps/iiif/.iiifrc-base.yml` explicitly lists the HSS built-in finalizers
    that are enabled (`collection-item-order`, `collection-thumbnail`,
    `featured-part-of`). Edit the global and store-specific `run` lists in
    `apps/iiif/.iiifrc-base.yml`.

    When switching from the older HSS preview, move any existing
    `apps/iiif/.iiif/cache` and `apps/iiif/.iiif/dev/cache` directories aside
    once. This refreshes the cached labels and removes legacy metadata copies
    that would collide with build-managed output.

    Build and test the IIIF output with:

    ```sh
    pnpm --filter @repo/iiif run build
    pnpm --filter @repo/iiif test
    pnpm --filter @repo/iiif verify
    ```

    Run the static site and its IIIF data service together. Start the optional documentation site separately with `pnpm dev:docs` on port 3001.

    ```sh
    pnpm dev
    ```

3.  **Open the source code and start editing!**

    Your site is now running at `http://localhost:3000`!

### Optional Vite development server

Use Node 24 and run `pnpm install` after switching branches. If the IIIF service
isn't already running on port 7111, start it in a separate terminal with
`pnpm --filter @repo/iiif dev`. Then run this from the repository root.

```sh
pnpm dev:vite
```

Open [the local site](http://127.0.0.1:5173/en). This starts only the site.
It uses the same IIIF and Typesense settings as Next.js. To test a different
dataset, set `NEXT_PUBLIC_IIIF_URL` and `NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME`
before starting the server.

Vite runs the app through vinext and regenerates Contentlayer data on startup
and after content edits. Stop the Next.js dev server before switching because
both write to the same Contentlayer directory. The vinext patch keeps Next.js
in charge of generating route types so its validator still works after switching.

`pnpm dev` still runs Next.js with IIIF. Validate the production site with
`pnpm --filter static-site build`, which uses Next.js.

## Collections and covers

Edit the ordered `&featuredCollections` list in `apps/iiif/.iiifrc-base.yml`.
The public IIIF index, featured feed and hydrated detail pages share this list.
The header and overview read the same feed. The search tree uses the breadcrumb
paths in `collections/site/collection.json` for deeper levels.

Central Heritage and Faculty Collections come directly from the CollectiveAccess
export. Their UUIDs map to stable URLs in `apps/iiif/scripts/flat-manifests.js`.
Update membership in the export so navigation, breadcrumbs and search agree.

### Sorting collections

For a manual top-level order, move the existing entries in `&featuredCollections`.
For example, move `- collections/mgm` above `- collections/tresor` to put MGM
first out of those two in both the navigation and the overview. Keep the other
entries in the list. For a nested collection, arrange its IIIF `items` array in
the desired order. File name prefixes are unnecessary.

To override individual collections, add this entry under the existing `config`
in `apps/iiif/.iiifrc-base.yml`, alongside `extract-thumbnail-local`.

```yaml
  collection-item-order:
    language: nl
    byCollection:
      collections/mgm: label
      collections/tresor: preserve
      collections/centrale-erfgoedcollectie: source
```

- `label` sorts by the preferred language (English by default), falling back to
  the first available label. The build sets one order for both site languages.
- `preserve` keeps the authored order.
- `source` follows build input order, with slug or ID as a tie-breaker.

Each key is the exact slug of the **parent** whose direct children should be
sorted. Rules do not cascade. Unknown slugs or modes fail the build. Rebuild
IIIF with `pnpm --filter @repo/iiif build` before rebuilding the site.

### Collection descriptions and covers

Collection overviews use the IIIF Description or Beschrijving metadata when present,
with the summary as a fallback. Cards keep the short summary. Put the introductory
paragraph first in each language's array. Extra paragraphs can be expanded on the overview.
A collection with no digital objects can use an empty `items` array.

For an art-directed cover, add a key such as `collections/tresor` to
`apps/static-site/src/collection-covers.json`, following the `featured` example.
Use a local manifest slug or an absolute manifest URL and a pixel region (`crop`).
Use `painting` for the stable painting annotation ID when scans can be reordered.
Otherwise `canvas` accepts a zero-based index or canvas ID. The optional `cropMobile` overrides
that region on smaller screens. Only configured collections show an immersive
hero. Other pages start with breadcrumbs, title and compact floating search.
Collection thumbnails remain available on cards.

Use **Show on collection pages** in the publication editor to associate an article
with specific collections. These selections are saved as `relatedCollections` in
front matter. Both translations share the association. A parent page lists the
article only when the parent is selected. Use the
[collection relationships guide](apps/static-site/relationships.md) to link
exhibitions. Search includes ancestor scopes for both types of related content.

## 🔎 Running search locally

The static site uses Typesense for search. By default, the development server uses the production search endpoint. To run it locally, start the
Typesense container from the monorepo root:

```sh
docker compose -f apps/static-site/docker-compose.typesense.yml up -d
```

This starts Typesense at `http://localhost:8108` with the API key `xyz`, and
the Typesense dashboard at `http://localhost:8109`. To make the local Next.js
app use that local index, add these values to `apps/static-site/.env.local` and
restart the dev server:

```sh
NEXT_PUBLIC_TYPESENSE_API_KEY=xyz
NEXT_PUBLIC_TYPESENSE_HOST=localhost
NEXT_PUBLIC_TYPESENSE_PORT=8108
NEXT_PUBLIC_TYPESENSE_PROTOCOL=http
NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME=manifests
```

Stop the local search containers with:

```sh
docker compose -f apps/static-site/docker-compose.typesense.yml down
```

### Search and homepage thumbnails

Set an image URL in `apps/iiif/helpers/thumbnail-overrides.js` to pin a cover.
Use `collections/<slug>`, `manifests/<slug>` (including exhibitions) or
`publications/<slug>` without a language prefix. The example entries are commented
out. Remove an entry to restore automatic selection. These are card images, so
the independent hero crops in `collection-covers.json` stay unchanged.

- Collections keep their own thumbnail or inherit the first available one in
  collection order, including nested items. The Delft finalizer must run after
  HSS's `collection-thumbnail` step to copy that result into search.
- For manifests without a thumbnail, the extractor looks for a DLCS painting
  service in canvas order, skipping text. The size presets and URL rules live in
  `apps/iiif/helpers/thumbnails.js`. Custom regions, rotations and other hosts
  keep their original URLs.
- Publications prefer the explicit image in either language before using the
  first available IIIF illustration. Illustration-only objects remain hidden
  from search. Missing or failed images use the category icon.
- Set `animateShuffle` to `false` on the HomepageSearch block to turn off the
  staggered swap. Image loading and the system reduced-motion setting work
  independently of this option.

Run the refresh commands below after editing covers. Use Shuffle to replace a
selection saved in an existing browser tab.

### Updating the search index

The search index is managed by `apps/static-site/search-cli.ts`. The CLI expects
to run from `apps/static-site`, because it reads both IIIF metadata from
`../iiif/build` and content generated from `apps/static-site/content/publications`.
Its defaults match the local Docker setup: `TYPESENSE_API_KEY=xyz`,
`TYPESENSE_HOST=localhost`, `TYPESENSE_PORT=8108`, `TYPESENSE_PROTOCOL=http`,
and `TYPESENSE_COLLECTION_NAME=manifests`. Set those non-`NEXT_PUBLIC`
variables before running the same commands if you need to target another
Typesense server.

Run these commands from the monorepo root to refresh the local index.

```sh
pnpm --filter @repo/iiif run build
pnpm --filter static-site run build:content
pnpm --filter static-site run search:manifests
```

After a successful import the CLI removes stale records automatically. If the
input is incomplete, too many records would disappear or the schema is
incompatible, check the build before retrying. For a clean rebuild use a fresh
collection name and `--create-only`. The previous index stays available until
you switch the site over. See [search indexing and recovery](apps/static-site/SEARCH.md)
for the full procedure and preview settings.

For acceptance checks, run the following from `apps/static-site` with the local
site, IIIF server and Typesense index running. Set `SITE_URL` for a different port.

```sh
bun test tests/collection-relationships.test.js
pnpm exec playwright install chromium webkit
SITE_URL=http://localhost:3000 node --test tests/*.test.mjs
# Repeat the touch regression in WebKit
SITE_URL=http://localhost:3000 TEST_WEBKIT=1 node --test tests/exhibition-navigation.test.mjs
```

## 🧐 Directories?

The project is a [Monorepo](https://turbo.build/repo/docs) with multiple projects in the same repository. There are 2 main applications. The IIIF building pipeline and the static site. They can be found under the `apps` directory.

## 💫 Deploy

    Run auto linting on your code to conform to the project standards

    ```sh
    pnpm run lint
    ```

    Building the project. It is recommended you confirm the build is running and passing before any pushes to the project repository.

    ```sh
    pnpm run build
    ```

Once you have a running build push to the project repo and open a pull request. Netlify will automatically build a preview of your branch and the details are availible on the pull request if you add a label "Deploy preview" to the pull request.

Main branch is automatically deployed to the live site.

## Useful links

[UX Wireframe](https://www.figma.com/file/emiQTuM5feCweZT4soUY4MJg/Wires?node-id=0:1)

[Live site](https://heritage.tudelft.nl/)

[Changelog](https://github.com/digirati-co-uk/heritage.tudelft.nl/issues)
