import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });
const panel = (page) => page.locator("[data-search-panel]");
const bar = (page) => page.locator("[data-search-panel] + div");
// Two 2.75rem buttons and three 1px borders.
const compactWidth = 91;

async function focused(locator) {
  await locator.and(locator.page().locator(":focus")).waitFor({ timeout: 6500 });
}

/** Resolves once the element's own transitions have finished, including any that replace interrupted ones. */
function settled(locator) {
  return locator.evaluate(async (element) => {
    const running = () => element.getAnimations().filter((animation) => animation.playState === "running");
    while (running().length) await Promise.all(running().map((animation) => animation.finished.catch(() => {})));
  });
}

function transitions(locator) {
  return locator.evaluate((element) =>
    element
      .getAnimations()
      .filter((animation) => animation.playState === "running")
      .map((animation) => animation.transitionProperty),
  );
}

async function floatingPage(browser, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, ...options });
  page.setDefaultTimeout(12000);
  await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
  await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
  await button(page, "Expand search").waitFor();
  await page.waitForFunction(
    (width) => Math.round(document.querySelector("[data-search-panel] + div").getBoundingClientRect().width) === width,
    compactWidth,
  );
  return page;
}

test("the floating search widens smoothly, then folds the panel away and compacts on close", async () => {
  const browser = await chromium.launch();
  try {
    const page = await floatingPage(browser);
    const full = await bar(page).evaluate((element) => element.parentElement.getBoundingClientRect().width);

    await button(page, "Expand search").click();
    assert.deepEqual(await transitions(bar(page)), ["width"], "the bar widens rather than jumping");
    assert.ok((await bar(page).boundingBox()).width < full);
    await focused(query(page));
    await settled(bar(page));
    assert.equal((await bar(page).boundingBox()).width, full);

    await query(page).fill("Delft");
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await dialog.locator("article").first().waitFor();
    await button(dialog, "Clear search query").click();
    await page.keyboard.press("Escape");

    // The panel stays on screen while it folds into the bar, but is already out of reach.
    await dialog.waitFor({ state: "hidden" });
    const closing = await panel(page).evaluate((element) => ({
      display: getComputedStyle(element).display,
      inert: element.inert,
      running: element.getAnimations().map((animation) => animation.transitionProperty),
    }));
    assert.equal(closing.display, "flex");
    assert.equal(closing.inert, true);
    assert.ok(closing.running.includes("opacity") && closing.running.includes("clip-path"), closing.running.join());
    await focused(button(page, "Expand search"));
    await settled(panel(page));
    assert.equal(await panel(page).evaluate((element) => getComputedStyle(element).display), "none");
    await settled(bar(page));
    assert.equal(Math.round((await bar(page).boundingBox()).width), compactWidth);
    await page.locator("[data-search-backdrop]").waitFor({ state: "hidden" });

    // Compact, the dock only takes pointer events on the bar itself.
    const beside = await bar(page).evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return document.elementFromPoint(rect.right + 40, rect.top + rect.height / 2)?.closest("[data-portable-search]");
    });
    assert.equal(beside, null, "the page beside the compact bar stays clickable");
  } finally {
    await browser.close();
  }
});

test("slow results show a delayed loading line, then the panel grows up from the bar", async () => {
  const browser = await chromium.launch();
  const { promise: held, resolve: release } = Promise.withResolvers();
  try {
    const page = await floatingPage(browser);
    await page.route("**/multi_search*", async (route) => {
      await held;
      await route.continue();
    });
    await button(page, "Expand search").click();
    const request = page.waitForRequest("**/multi_search*");
    await query(page).fill("Delft");
    await request;
    const progress = () =>
      page.evaluate(() => {
        const line = document.querySelector("[data-search-panel] .search-progress");
        return line ? Number(getComputedStyle(line, "::after").opacity) : null;
      });
    // Quick responses land before the line would show.
    assert.equal(await progress(), 0);
    await page.waitForFunction(() => {
      const line = document.querySelector("[data-search-panel] .search-progress");
      return line && Number(getComputedStyle(line, "::after").opacity) === 1;
    });
    await settled(panel(page));
    const loading = await panel(page).boundingBox();
    assert.ok(loading.height <= 100, `waits as a short strip, got ${loading.height}`);
    assert.equal(await panel(page).getAttribute("data-revealed"), null);

    release();
    await page.locator("[data-search-panel][data-revealed]").waitFor();
    assert.ok((await transitions(panel(page))).includes("height"), "grows rather than jumping");
    const hits = panel(page).locator("[data-search-hits]");
    assert.ok(await hits.evaluate((element) => element.getAnimations().some((a) => a.animationName === "search-rise")));
    await settled(panel(page));
    const open = await panel(page).boundingBox();
    assert.ok(open.height > 400, `grown to full height, got ${open.height}`);
    assert.ok(Math.abs(open.y + open.height - loading.y - loading.height) <= 1, "grows upwards from the bar");
    await page.waitForFunction(() => !document.querySelector("[data-search-panel] .search-progress"));
  } finally {
    release();
    await browser.close();
  }
});

test("rapid open and close settles in the last requested state", async () => {
  const browser = await chromium.launch();
  try {
    const page = await floatingPage(browser);
    const filters = button(page, "Filters");
    await filters.click();
    await button(page, "Close").click();
    await filters.click();
    await focused(button(page, "Close filters"));
    await settled(panel(page));
    const open = await panel(page).evaluate((element) => ({
      display: getComputedStyle(element).display,
      opacity: getComputedStyle(element).opacity,
      inert: element.inert,
    }));
    assert.deepEqual(open, { display: "flex", opacity: "1", inert: false });

    await button(page, "Close").click();
    await filters.click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await focused(filters);
    await settled(panel(page));
    await settled(bar(page));
    assert.equal(await panel(page).evaluate((element) => getComputedStyle(element).display), "none");
    assert.equal(Math.round((await bar(page).boundingBox()).width), compactWidth);
  } finally {
    await browser.close();
  }
});

test("reduced motion opens, grows and closes the search without animating", async () => {
  const browser = await chromium.launch();
  try {
    const page = await floatingPage(browser, { reducedMotion: "reduce" });
    await button(page, "Expand search").click();
    assert.deepEqual(await transitions(bar(page)), []);
    await focused(query(page));
    await query(page).fill("Delft");
    await page.locator("[data-search-panel][data-revealed]").waitFor();
    assert.deepEqual(await transitions(panel(page)), []);
    assert.ok((await panel(page).boundingBox()).height > 400);
    await button(page, "Clear search query").click();
    await page.keyboard.press("Escape");
    await focused(button(page, "Expand search"));
    assert.equal(await panel(page).evaluate((element) => getComputedStyle(element).display), "none");
    assert.equal(Math.round((await bar(page).boundingBox()).width), compactWidth);
  } finally {
    await browser.close();
  }
});

test("on phones the results rise from the bar and closing leaves nothing in the page flow", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle", timeout: 60000 });
    const anchor = await page.locator("[data-portable-search]").boundingBox();
    await button(page, "Expand search").tap();
    await query(page).fill("Delft");
    assert.ok((await transitions(panel(page))).includes("clip-path"));
    await page.getByRole("dialog").locator("article").first().waitFor();
    await button(page, "Clear search query").tap();
    await button(page, "Close").tap();
    assert.equal(await panel(page).evaluate((element) => getComputedStyle(element).display), "none");
    assert.deepEqual(await page.locator("[data-portable-search]").boundingBox(), anchor);
    await settled(bar(page));
    assert.equal(Math.round((await bar(page).boundingBox()).width), compactWidth);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await browser.close();
  }
});

test("thumbnails fade in once loaded and missing images show a type icon", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
    const { promise: held, resolve: release } = Promise.withResolvers();
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "image") await held;
      await route.continue();
    });
    await query(page).fill("publicatie");
    const dialog = page.getByRole("dialog");
    const image = dialog.locator("article img").first();
    await image.waitFor();
    assert.equal(await image.evaluate((element) => getComputedStyle(element).opacity), "0");
    // Publications without an image get an icon rather than an empty box.
    await dialog
      .locator("article", { hasText: "Publication" })
      .locator("[data-thumbnail-fallback=publication] svg")
      .first()
      .waitFor();
    release();
    const loaded = await dialog.locator("article img[data-loaded]").first().elementHandle();
    await page.waitForFunction((element) => getComputedStyle(element).opacity === "1", loaded);
    // Opacity can round to 1 a frame before the transition finishes.
    await settled(loaded);
    assert.deepEqual(await transitions(loaded), []);

    // A thumbnail that fails to load falls back to the icon for its type.
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.route("**/*", (route) =>
      route.request().resourceType() === "image" ? route.abort() : route.continue(),
    );
    await query(page).fill("Bauernfeind");
    const first = dialog.locator("article").first();
    await first.filter({ hasText: /Bauernfeind/i }).waitFor();
    await first.locator("[data-thumbnail-fallback=image] svg").waitFor();
    assert.equal(await first.locator("img").count(), 0);
  } finally {
    await browser.close();
  }
});
