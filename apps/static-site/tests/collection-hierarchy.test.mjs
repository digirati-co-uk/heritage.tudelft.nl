// Run with the static site, IIIF server and search index available.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

async function expandAll(facet) {
  for (;;) {
    const closed = facet.locator('button[aria-expanded="false"]');
    if (!(await closed.count())) return;
    await closed.first().click();
  }
}

/** The deepest branch of the tree: its root, a deepest leaf, and every slug beneath the root. */
function deepestBranch(facet) {
  return facet.evaluate((element) => {
    const slugOf = (li) => li.querySelector(":scope > div input[type=checkbox]").value;
    const depth = (li) => 1 + Math.max(0, ...[...li.querySelectorAll(":scope > ul > li")].map(depth));
    const roots = [...element.querySelectorAll(":scope > div > ul > li")];
    const root = roots.sort((a, b) => depth(b) - depth(a))[0];
    let leaf = root;
    while (leaf.querySelector(":scope > ul > li")) {
      leaf = [...leaf.querySelectorAll(":scope > ul > li")].sort((a, b) => depth(b) - depth(a))[0];
    }
    const ancestors = [];
    for (let li = leaf.parentElement.closest("li"); li && root.contains(li); li = li.parentElement.closest("li"))
      ancestors.push(slugOf(li));
    return {
      root: slugOf(root),
      title: root.querySelector(":scope > div label span").firstChild.textContent.trim(),
      depth: depth(root),
      leaf: slugOf(leaf),
      ancestors,
      all: [...new Set([...root.querySelectorAll("input[type=checkbox]")].map((input) => input.value))],
    };
  });
}

const states = (facet, slugs) =>
  facet.evaluate(
    (element, values) =>
      Object.fromEntries(
        values.map((value) => [
          value,
          [...element.querySelectorAll("input[type=checkbox]")]
            .filter((input) => input.value === value)
            .map((input) => input.dataset.selection),
        ]),
      ),
    slugs,
  );

const urlCollections = (page) =>
  page.evaluate(() =>
    [...new URLSearchParams(location.search)]
      .filter(([key]) => /\[refinementList\]\[collectionSlugs\]/.test(key))
      .map(([, value]) => value),
  );

test("collection facets select whole branches, show partial parents and keep chips, URL and results in step", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
    page.setDefaultTimeout(15000);
    await page.goto(`${origin}/en/search`, { waitUntil: "networkidle", timeout: 120000 });
    const facet = page
      .locator("details")
      .filter({ has: page.getByRole("searchbox", { name: "Search in collections" }) });
    await facet.locator('button[aria-expanded="false"]').first().waitFor();
    await expandAll(facet);
    const branch = await deepestBranch(facet);
    assert.ok(branch.depth >= 3, `expected a nested branch, got depth ${branch.depth}`);
    const chips = page.getByRole("list", { name: "Active filters" }).getByRole("button", { name: /^Remove / });
    const box = (slug) => facet.locator(`input[type=checkbox][value="${slug}"]`).first();
    const allIn = async (slugs, state) =>
      page.waitForFunction(
        ({ slugs, state }) =>
          slugs.every((slug) =>
            [...document.querySelectorAll(`input[type=checkbox][value="${slug}"]`)].every(
              (input) => input.dataset.selection === state,
            ),
          ),
        { slugs, state },
      );

    // Selecting the root selects every descendant at every depth, with one chip for the root.
    let request = page.waitForRequest((r) => r.url().includes("multi_search") && r.postData()?.includes(branch.leaf));
    await box(branch.root).check();
    await allIn(branch.all, "all");
    await request;
    await page.waitForFunction((n) => new URLSearchParams(location.search).size >= n, branch.all.length);
    assert.deepEqual(new Set(await urlCollections(page)), new Set(branch.all));
    assert.deepEqual(await chips.allInnerTexts(), [branch.title]);

    // Deselecting a deep leaf leaves every ancestor partial and lists the remaining selections as chips.
    request = page.waitForRequest(
      (r) => r.url().includes("multi_search") && !r.postData()?.includes(`${branch.leaf}\``),
    );
    await box(branch.leaf).uncheck();
    await allIn([branch.leaf], "none");
    await allIn(branch.ancestors, "some");
    assert.equal(await box(branch.root).evaluate((input) => input.indeterminate), true);
    const filter = JSON.parse((await request).postData()).searches[0].filter_by ?? "";
    assert.ok(!filter.includes(`\`${branch.leaf}\``));
    assert.ok(!filter.includes(`\`${branch.root}\``));
    await page.waitForFunction((root) => !decodeURIComponent(location.search).includes(`=${root}&`), branch.root);
    const remaining = await urlCollections(page);
    assert.ok(!remaining.includes(branch.leaf) && !remaining.includes(branch.root));
    assert.deepEqual(
      new Set(remaining),
      new Set(branch.all.filter((slug) => slug !== branch.leaf && !branch.ancestors.includes(slug))),
    );
    assert.ok((await chips.count()) > 1);
    assert.ok(!(await chips.allInnerTexts()).includes(branch.title));

    // Removing a chip deselects that collection; reselecting everything collapses back to the root chip.
    const chipCount = await chips.count();
    await chips.first().click();
    await page.waitForFunction(
      (n) => document.querySelectorAll('[aria-label="Active filters"] button[aria-label^="Remove "]').length !== n,
      chipCount,
    );
    await box(branch.root).check();
    await allIn(branch.all, "all");
    await page.waitForFunction(
      () => document.querySelectorAll('[aria-label="Active filters"] button[aria-label^="Remove "]').length === 1,
    );
    await box(branch.leaf).uncheck();
    await allIn(branch.ancestors, "some");
    await box(branch.leaf).check();
    await allIn(branch.all, "all");
    assert.deepEqual(await chips.allInnerTexts(), [branch.title]);

    // A shared link naming only the root opens with the complete selection.
    const index = [...new URLSearchParams(new URL(page.url()).search).keys()][0].split("[")[0];
    await page.goto(
      `${origin}/en/search?${encodeURIComponent(`${index}[refinementList][collectionSlugs][0]`)}=${encodeURIComponent(branch.root)}`,
    );
    await facet.getByRole("checkbox").first().waitFor();
    await allIn([branch.root], "all");
    assert.deepEqual(await chips.allInnerTexts(), [branch.title]);
    await expandAll(facet);
    await allIn(branch.all, "all");
  } finally {
    await browser.close();
  }
});
