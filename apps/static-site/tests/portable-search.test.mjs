import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });

async function focused(locator) {
  await locator.and(locator.page().locator(":focus")).waitFor({ timeout: 6500 });
}

function settled(locator) {
  return locator.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
}

const search = (page) => page.getByRole("dialog", { name: "Search", exact: true });
const headerSearch = (page) => page.locator("[data-site-header] [data-search-trigger]:visible");

test("portable search preserves scope on the full page and supports clearing it", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections/centrale-erfgoedcollectie`);
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("main h1").innerText(), "Central Heritage Collection");
    assert.equal(await page.locator("main h1").evaluate((heading) => heading.getBoundingClientRect().top < 300), true);
    assert.equal(await query(page).isVisible(), false);
    await button(page, "Search this collection").click();
    const response = page.waitForResponse(
      (r) =>
        r.url().includes("multi_search") &&
        r.request().postData()?.includes("centrale-erfgoedcollectie") &&
        r.request().postData()?.includes("Bauernfeind"),
    );
    await query(page).fill("Dubbel Bauernfeind-prisma");
    const result = (await (await response).json()).results[0];
    assert.ok(result.hits.some(({ document }) => document.slug === "objects/009d29e8-e196-451f-8422-265b6ff27fb1"));
    await page.locator("article").first().waitFor();
    await button(page, "Filters").click();
    await page.getByRole("searchbox", { name: "Search in collections" }).waitFor();
    await page.getByRole("link", { name: "Open full search" }).click();
    await page.waitForURL("**/en/search?*");
    await page.locator("article").first().waitFor();
    assert.equal(await query(page).inputValue(), "Dubbel Bauernfeind-prisma");
    const remove = page.getByRole("button", { name: /Remove In Central Heritage Collection/i });
    await remove.click();
    await page.waitForFunction(() => !decodeURIComponent(location.search).includes("[scope]"));
    await page.reload();
    await page.locator("article").first().waitFor();
    assert.equal(await remove.count(), 0);
    assert.equal(await query(page).inputValue(), "Dubbel Bauernfeind-prisma");
  } finally {
    await browser.close();
  }
});

test("the header opens the search with browse results in the scope of the page", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(30000);
    for (const [path, filter, scope] of [
      [
        "/en/collections/centrale-erfgoedcollectie",
        "collections/centrale-erfgoedcollectie",
        "In Central Heritage Collection",
      ],
      ["/en/publications", "pageType:=[`Publication`]", "Publication"],
      ["/en/exhibitions", "pageType:=[`Exhibition`]", "Exhibition"],
      ["/en/about"],
    ]) {
      await page.goto(origin + path, { waitUntil: "networkidle", timeout: 90000 });
      const response = page.waitForResponse((r) => r.url().includes("multi_search"));
      await headerSearch(page).click();
      await focused(query(page));
      const { results } = await (await response).json();
      const sent = (await response).request().postData();
      if (filter) assert.ok(sent.includes(filter), `${path} sent ${sent}`);
      const dialog = search(page);
      await dialog.getByText(new RegExp(`^${results[0].found.toLocaleString("en")} results$`)).waitFor();
      const remove = dialog.getByRole("button", { name: /^Remove / });
      assert.equal(await remove.count(), scope ? 1 : 0, path);
      if (!scope) continue;
      assert.equal(await remove.innerText(), scope);
      await remove.press("Enter");
      await remove.waitFor({ state: "detached" });
      // Removing the focused chip leaves focus on a control beside it rather than at the start.
      await focused(button(dialog, "Filters"));
      await page.waitForFunction(
        (scoped) =>
          Number(document.querySelector("[data-search-panel] section output").textContent.replace(/\D/g, "")) > scoped,
        results[0].found,
      );
    }
  } finally {
    await browser.close();
  }
});

test("mobile search opens over a scrolled page, applies filters and returns to the same place", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
    const scroll = await page.evaluate(() => scrollY);
    assert.ok(scroll > 0);
    assert.equal(await page.locator("main [data-search-trigger]").count(), 1, "no floating duplicate");
    await page.keyboard.press("Meta+k");
    const dialog = search(page);
    await dialog.locator("article").first().waitFor();
    await query(page).fill("Delft");
    await button(dialog, "Filters").tap();
    const filter = dialog.getByRole("searchbox", { name: "Search in collections" });
    await filter.fill("geodesie");
    await dialog
      .getByRole("checkbox", { name: /Geodesie/ })
      .first()
      .check();
    await dialog.getByRole("button", { name: /^Show / }).tap();
    await dialog.getByRole("button", { name: /^Remove .*Geodesie/ }).waitFor();
    await dialog.locator("article").first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button(dialog, "Close").tap();
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await page.evaluate(() => scrollY), scroll);
  } finally {
    await browser.close();
  }
});

test("the search keeps its controls in one row below the header with filters beside the results", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
    await headerSearch(page).click();
    const dialog = search(page);
    await dialog.locator("article").first().waitFor();
    await settled(dialog);
    const header = await page.locator("[data-site-header]").boundingBox();
    const panel = await dialog.boundingBox();
    assert.equal(panel.y - (header.y + header.height), 16, "keeps a gap below the header");
    assert.deepEqual([panel.x, panel.width], [80, 1200], "spans the content width");
    assert.ok(panel.y + panel.height <= 850 - 16);
    const controls = [
      query(page),
      button(dialog, "Filters"),
      dialog.getByRole("link", { name: "Open full search" }),
      button(dialog, "Close"),
    ];
    const boxes = await Promise.all(controls.map((control) => control.boundingBox()));
    for (const [index, box] of boxes.entries()) {
      assert.ok(Math.abs(box.y - boxes[0].y) <= 1, "one row");
      if (index) assert.ok(box.x >= boxes[index - 1].x + boxes[index - 1].width, "in reading order");
    }
    const backdrop = page.locator("[data-search-backdrop]");
    assert.match(await backdrop.evaluate((element) => getComputedStyle(element).backdropFilter), /blur/);

    // Typing and clearing change the results, never the layout around them.
    const results = dialog.locator("section[aria-label='Search results']");
    const original = await results.boundingBox();
    await query(page).fill("Delft");
    await dialog.locator("article mark").first().waitFor();
    assert.deepEqual(await results.boundingBox(), original);
    await button(dialog, "Clear search query").click();
    assert.deepEqual(await dialog.boundingBox(), panel);

    // The filter column takes space from the list without changing the height or covering hits.
    await button(dialog, "Filters").click();
    const sheet = dialog.getByRole("complementary", { name: "Filters" });
    await sheet.getByRole("searchbox", { name: "Search in collections" }).waitFor();
    await settled(sheet);
    const [sheetBox, listBox] = await Promise.all([sheet.boundingBox(), results.boundingBox()]);
    assert.ok(Math.abs(sheetBox.x - (listBox.x + listBox.width)) <= 1, "columns meet without overlapping");
    assert.ok(Math.abs(sheetBox.x + sheetBox.width - (panel.x + panel.width)) <= 1, "anchored to the right");
    assert.equal(listBox.height, original.height);
    assert.equal(listBox.y, original.y);
    assert.ok(sheetBox.width < listBox.width / 2);
    assert.ok(await dialog.locator("article").first().isVisible());

    await button(sheet, "Close filters").click();
    assert.ok(
      await sheet.evaluate((el) => el.getAnimations().some((animation) => animation.transitionProperty === "width")),
      "the column slides out",
    );
    await sheet.waitFor({ state: "hidden" });
    assert.deepEqual(await results.boundingBox(), original);
    await focused(button(dialog, "Filters"));

    // Clicking the backdrop dismisses the search.
    await page.mouse.click(5, 5);
    await dialog.waitFor({ state: "hidden" });
    await backdrop.waitFor({ state: "hidden" });
    await focused(headerSearch(page));

    // Once the header has scrolled away the same gap is kept from the top of the window.
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
    await page.keyboard.press("Meta+k");
    await settled(dialog);
    assert.equal((await dialog.boundingBox()).y, 16);
  } finally {
    await browser.close();
  }
});

test("a result for the page underneath closes the search, other results navigate", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(30000);
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle", timeout: 60000 });
    await button(page, "Search this collection").click();
    const dialog = search(page);
    await dialog.locator('article nav a[href="/en/collections/mgm"]').first().click();
    await dialog.waitFor({ state: "hidden" });
    await focused(button(page, "Search this collection"));
    await page.keyboard.press("Enter");
    const result = dialog.locator("article h3 a").first();
    const href = await result.getAttribute("href");
    await result.click();
    await page.waitForURL(`**${href}`);
    await dialog.waitFor({ state: "hidden" });
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), "hidden");
  } finally {
    await browser.close();
  }
});

test("mobile filters open as a partial sheet over visible results and dismiss clearly", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    await headerSearch(page).tap();
    await query(page).fill("Delft");
    const dialog = search(page);
    await dialog.locator("article").first().waitFor();
    await button(dialog, "Filters").tap();
    const sheet = dialog.getByRole("complementary", { name: "Filters" });
    await button(sheet, "Close filters").waitFor();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    await button(sheet, "Close filters").focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await dialog.locator("section[aria-label='Search results'] :focus").count(), 0);
    const box = await sheet.boundingBox();
    const results = await dialog.locator("section[aria-label='Search results']").boundingBox();
    assert.ok(box.height >= results.height * 0.8 && box.height < results.height * 0.9);
    const firstResult = await dialog.locator("article").first().boundingBox();
    assert.ok(firstResult.y < box.y, "the first result stays visible above the sheet");

    await sheet.evaluate((element) => {
      element.addEventListener("transitionend", (event) => {
        if (event.target === element && event.propertyName === "transform") element.dataset.exited = "true";
      });
    });
    await sheet.getByRole("button", { name: /^Show / }).tap();
    await dialog.locator('aside[data-exited="true"]').waitFor({ state: "attached" });
    await sheet.waitFor({ state: "hidden" });
    await focused(button(dialog, "Filters"));
    await button(dialog, "Filters").tap();
    await button(sheet, "Close filters").tap();
    await sheet.waitFor({ state: "hidden" });
    await button(dialog, "Filters").tap();
    await button(sheet, "Close filters").waitFor();
    // Tapping the dimmed results above the sheet returns to them as well.
    await page.touchscreen.tap(180, results.y + 20);
    await sheet.waitFor({ state: "hidden" });
    assert.ok(await dialog.locator("article").first().isVisible());
  } finally {
    await browser.close();
  }
});

test("the copy search link is offered on the full search page only", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/search`, { waitUntil: "networkidle" });
    await query(page).fill("Delft");
    await page.waitForFunction(() => decodeURIComponent(location.search).includes("[query]=Delft"));
    await page.getByRole("button", { name: "Copy search link" }).click();
    await page.getByText("Search link copied").waitFor();
    const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
    const params = (url) => [...url.searchParams].map((pair) => pair.join("=")).sort();
    assert.equal(link.pathname, "/en/search");
    assert.deepEqual(params(link), params(new URL(page.url())));

    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    await headerSearch(page).click();
    await search(page).locator("article").first().waitFor();
    assert.equal(await page.getByRole("button", { name: "Copy search link" }).count(), 0);
  } finally {
    await browser.close();
  }
});

test("collection scope checks the whole branch and can be narrowed from the facet panel", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle", timeout: 90000 });
    await button(page, "Search this collection").click();
    const dialog = search(page);
    await dialog.locator("article").first().waitFor();
    await button(dialog, "Filters").click();
    const parent = dialog.locator('input[value="collections/mgm"]');
    await parent.waitFor();
    assert.ok(await parent.isChecked());
    await parent.locator("xpath=../..").getByRole("button").click();
    const minerals = dialog.locator('input[value="collections/mgm-minerals"]');
    assert.ok(await minerals.isChecked());
    const chip = dialog.getByRole("button", { name: /Remove In Mineralogical/ });
    assert.equal(await chip.count(), 1);
    await minerals.uncheck();
    await chip.waitFor({ state: "detached" });
    assert.equal(await parent.getAttribute("data-selection"), "some");
    assert.ok(await dialog.locator('input[value="collections/mgm-archive-excursion-guides"]').isChecked());
    assert.ok(!(await minerals.isChecked()));
  } finally {
    await browser.close();
  }
});

test("paging through publications keeps the search open", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/publications`, { waitUntil: "networkidle", timeout: 90000 });
    await headerSearch(page).click();
    const dialog = search(page);
    const first = dialog.locator("article h3 a").first();
    const href = await first.getAttribute("href");
    await dialog.getByRole("link", { name: "Results page 2" }).click();
    assert.ok(await dialog.isVisible());
    await page.waitForFunction((old) => {
      const hit = document.querySelector("[data-search-panel] article h3 a");
      return hit && hit.getAttribute("href") !== old;
    }, href);
    assert.notEqual(await dialog.getAttribute("data-open", { timeout: 1500 }), null);
    assert.ok(await dialog.isVisible());
  } finally {
    await browser.close();
  }
});

test("full search carries the query and page type while the search panel loads", async () => {
  const browser = await chromium.launch();
  let resume;
  const blocked = new Promise((resolve) => {
    resume = resolve;
  });
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/publications`, { waitUntil: "networkidle", timeout: 90000 });
    await page.route("**/*.js*", async (route) => {
      await blocked;
      await route.continue();
    });
    await headerSearch(page).click();
    await query(page).fill("Delft");
    const href = await search(page).getByRole("link", { name: "Open full search" }).getAttribute("href");
    const params = new URL(href, origin).searchParams;
    assert.ok([...params].some(([key, value]) => key.endsWith("[query]") && value === "Delft"));
    assert.ok(
      [...params].some(([key, value]) => key.endsWith("[refinementList][pageType][0]") && value === "Publication"),
    );
  } finally {
    resume();
    await browser.close();
  }
});
