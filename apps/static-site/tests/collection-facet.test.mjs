// Run with the static site, IIIF server and search index available.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

test("collection facet searches groups, filters membership and links coloured badges", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${process.env.SITE_URL || "http://localhost:3000"}/en/search`);
    const search = page.getByRole("searchbox", { name: "Search in collections" });
    await search.waitFor();
    await page.getByRole("checkbox", { name: /^Trésor \([1-9]/ }).waitFor();
    const facet = page.locator("details").filter({ has: search });
    await search.fill("geodesie");
    // The export places Geodesie only under Central Heritage.
    assert.equal(await facet.getByRole("checkbox", { name: /Collectie Geodesie/ }).count(), 1);
    assert.equal(await facet.getByRole("checkbox", { name: /Trésor/ }).count(), 0);
    await search.fill("");
    await facet.getByRole("button", { name: /Central Heritage Collection/ }).click();
    await facet.getByRole("checkbox", { name: /Collectie Geodesie/ }).waitFor();

    const selected = "collections/tresor";
    const responsePromise = page.waitForResponse(
      (response) => response.url().includes("multi_search") && (response.request().postData() || "").includes(selected),
    );
    await facet.getByRole("checkbox", { name: /^Trésor / }).check();
    const data = await (await responsePromise).json();
    const result = data.results[0];
    assert.ok(result.found > 0);
    assert.ok(result.hits.every(({ document }) => document.collectionSlugs.includes(selected)));
    const hit = result.hits.find(({ document }) => document.partOf?.some((part) => part["hss:slug"] === selected));
    assert.ok(hit, "the filtered response should include a Trésor breadcrumb");
    const article = page.locator("article").filter({ has: page.locator(`h3 a[href="/en/${hit.document.slug}"]`) });
    const badge = article.locator("nav a").last();
    await badge.waitFor();
    assert.equal(await badge.evaluate((element) => getComputedStyle(element).backgroundColor), "rgb(59, 130, 246)");
    const parent = hit.document.partOf.at(-1);
    assert.equal(await badge.getAttribute("href"), `/en/${parent["hss:slug"]}`);
    assert.equal(await badge.textContent(), parent.label.en?.[0] || Object.values(parent.label).flat()[0]);
    await facet.getByRole("checkbox", { name: /^Trésor / }).uncheck();
    assert.equal(await facet.getByRole("checkbox", { name: /^Trésor / }).isChecked(), false);
    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    assert.ok(await facet.evaluate((element) => element.getBoundingClientRect().right <= window.innerWidth));
  } finally {
    await browser.close();
  }
});

test("page type and period are applied together and survive reloading a shared URL", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(`${process.env.SITE_URL || "http://localhost:3000"}/en/search`);
    const object = page.getByRole("checkbox", { name: /^Object \(/ });
    const filtered = page.waitForResponse(
      (r) => r.url().includes("multi_search") && r.request().postData()?.includes("pageType:"),
    );
    await object.check();
    await filtered;
    await page.waitForURL(/pageType/);
    await page
      .locator("summary")
      .filter({ hasText: /^Period$/i })
      .click();
    const slider = page.getByRole("slider").first();
    const from = Number(await slider.inputValue()) + 1;
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("multi_search") &&
        r.request().postData()?.includes("pageType:") &&
        r.request().postData()?.includes("year:"),
    );
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    const result = (await (await response).json()).results[0];
    assert.ok(result.found > 0);
    assert.ok(result.hits.every(({ document }) => document.pageType === "Object" && document.year >= from));
    await page.waitForFunction(() => decodeURIComponent(location.search).includes("[range][year]"));
    await page.reload();
    await page.locator("article").first().waitFor();
    assert.ok(await object.isChecked());
    await page
      .locator("summary")
      .filter({ hasText: /^Period$/i })
      .click();
    assert.equal(Number(await slider.inputValue()), from);
  } finally {
    await browser.close();
  }
});

test("copying immediately after a refinement shares the latest collection selection", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
    await page.goto(`${process.env.SITE_URL || "http://localhost:3000"}/en/search`);
    const faculty = page.getByRole("checkbox", { name: /^Faculty Collections/ });
    await faculty.check();
    await page.getByRole("button", { name: "Copy search link" }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(decodeURIComponent(link), /collections\/facultaire-collecties/);
    await page.goto(link);
    await faculty.waitFor();
    assert.ok(await faculty.isChecked());
  } finally {
    await browser.close();
  }
});
