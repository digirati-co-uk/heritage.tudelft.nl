# Collection relationships

Collection pages show related publications and exhibitions in the sidebar and in cards above the collection items. Publication and exhibition pages link back to their related collections.

For a publication, use **Show on collection pages** in the development editor or add `relatedCollections` to its MDX frontmatter. The entries are IIIF slugs such as `collections/example-collection`. Translations with the same publication ID share the associations, so an entry on either translation applies in both languages.

For an exhibition, add its route ID and the related collection slugs to [exhibition-collections.json](src/exhibition-collections.json). This example links an exhibition to two collections.

```json
{
  "example-exhibition": ["collections/example-collection", "collections/example-subcollection"]
}
```

Use the ID from `/exhibitions/<id>` and collection slugs from the `hss:slug` field of each IIIF collection. Each entry applies to the named collection, including collections with no digitised items. Add a parent or child separately when it should also show the relationship. The exhibition must be in the IIIF exhibitions collection. The site uses IIIF labels, summaries and thumbnails for exhibition cards.

Run the fixture tests from `apps/static-site` with `bun test tests/collection-relationships.test.js`.
