import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });

async function focused(locator) {
  await locator.and(locator.page().locator(":focus")).waitFor({ timeout: 6500 });
}

// The panel opens as a loading strip and grows once results arrive; measure it after that motion.
async function grown(page) {
  await page.waitForFunction(() => {
    const panel = document.querySelector("[data-search-panel][data-revealed]");
    return panel?.getAnimations().every((animation) => animation.playState !== "running");
  });
}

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
    await button(page, "Expand search").click();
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
    await page.getByRole("link", { name: "Open full search results" }).click();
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

test("mobile search expands after scrolling, switches panels and closes", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`);
    await button(page, "Expand search").waitFor();
    await page.waitForLoadState("networkidle");
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView());
    await page.waitForFunction(() =>
      [...document.querySelectorAll("main button")].some(
        (button) =>
          button.getAttribute("aria-label") === "Expand search" &&
          button.getBoundingClientRect().top > 0 &&
          button.getBoundingClientRect().bottom <= window.innerHeight,
      ),
    );
    await button(page, "Expand search").tap();
    await query(page).fill("Delft");
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await dialog.locator("article").first().waitFor();
    await button(dialog, "Filters").tap();
    const filter = dialog.getByRole("searchbox", { name: "Search in collections" });
    await filter.fill("geodesie");
    await dialog
      .getByRole("checkbox", { name: /Geodesie/ })
      .first()
      .check();
    await button(dialog, "Search results").tap();
    await dialog.locator("article").first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button(dialog, "Close").tap();
    await dialog.waitFor({ state: "hidden" });
  } finally {
    await browser.close();
  }
});

test("expanded floating search spans the content width below the header with a blurred backdrop", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    const hero = await query(page).evaluate((input) => input.closest("[data-portable-search]").getBoundingClientRect());
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
    await button(page, "Expand search").click();
    await query(page).fill("Delft");
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await dialog.locator("article").first().waitFor();
    await grown(page);
    const panel = await dialog.evaluate((element) => element.getBoundingClientRect());
    assert.ok(Math.abs(panel.left - hero.left) <= 1 && Math.abs(panel.right - hero.right) <= 1, "matches hero width");
    const top = await dialog.locator("section[aria-label='Search results']").evaluate((element) => {
      const panelTop = element.closest("[id]").getBoundingClientRect().top;
      const header = document.querySelector("[data-site-header]").getBoundingClientRect().bottom;
      return { panelTop, gap: panelTop - Math.max(0, header) };
    });
    assert.ok(top.gap >= 16, `keeps a gap above the panel, got ${top.gap}`);
    assert.ok(top.panelTop < 120, "uses most of the available height");
    const backdrop = page.locator("[data-search-backdrop]");
    assert.match(await backdrop.evaluate((element) => getComputedStyle(element).backdropFilter), /blur/);

    // The filter column takes space from the list without changing the height or covering hits.
    const results = dialog.locator("section[aria-label='Search results']");
    const original = await results.boundingBox();
    await button(dialog, "Filters").click();
    const sheet = dialog.getByRole("complementary", { name: "Filters" });
    await sheet.getByRole("searchbox", { name: "Search in collections" }).waitFor();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
    const [sheetBox, listBox] = await Promise.all([
      sheet.boundingBox(),
      dialog.locator("section[aria-label='Search results']").boundingBox(),
    ]);
    assert.ok(Math.abs(sheetBox.x - (listBox.x + listBox.width)) <= 1, "columns meet without overlapping");
    assert.ok(Math.abs(sheetBox.x + sheetBox.width - panel.right) <= 1, "anchored to the right");
    assert.equal(listBox.height, original.height);
    assert.equal(listBox.y, original.y);
    assert.ok(listBox.width < original.width);
    assert.ok(Math.abs(sheetBox.y + sheetBox.height - (listBox.y + listBox.height)) <= 1, "anchored to the bottom");
    assert.ok(sheetBox.width < listBox.width / 2);
    assert.ok(await dialog.locator("article").first().isVisible());

    // Closing slides the column out and gives the list its width back, again without a height change.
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
    await button(page, "Expand search").tap();
    await query(page).fill("Delft");
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await dialog.locator("article").first().waitFor();
    await button(dialog, "Filters").tap();
    const sheet = dialog.getByRole("complementary", { name: "Filters" });
    await button(sheet, "Close filters").waitFor();
    await sheet.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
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
    await page.touchscreen.tap(180, box.y / 2);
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
    await query(page).fill("Delft");
    await page.getByRole("dialog").locator("article").first().waitFor();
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
    await button(page, "Filters").click();
    const dialog = page.getByRole("dialog");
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
