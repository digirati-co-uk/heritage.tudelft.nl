import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });
const panel = (page) => page.locator("[data-search-panel]");
const opener = (page) => page.locator("main").getByRole("button", { name: "Search collections", exact: true });
const display = (page) => panel(page).evaluate((element) => getComputedStyle(element).display);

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

async function collectionsPage(browser, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, ...options });
  page.setDefaultTimeout(12000);
  await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
  return page;
}

test("results unfold below the field and fold away on close", async () => {
  const browser = await chromium.launch();
  try {
    const page = await collectionsPage(browser);
    await opener(page).click();
    assert.ok((await transitions(panel(page))).includes("clip-path"));
    await focused(query(page));
    await page.getByRole("dialog").locator("article").first().waitFor();
    await settled(panel(page));
    await page.keyboard.press("Escape");

    // The panel stays on screen while it folds away, but is already out of reach.
    const closing = await panel(page).evaluate((element) => ({
      display: getComputedStyle(element).display,
      inert: element.inert,
      running: element.getAnimations().map((animation) => animation.transitionProperty),
    }));
    assert.equal(closing.display, "flex");
    assert.equal(closing.inert, true);
    assert.ok(closing.running.includes("opacity") && closing.running.includes("clip-path"), closing.running.join());
    await focused(opener(page));
    await settled(panel(page));
    assert.equal(await display(page), "none");
    await page.locator("[data-search-backdrop]").waitFor({ state: "hidden" });
  } finally {
    await browser.close();
  }
});

test("slow results show a delayed loading line without moving the layout when they land", async () => {
  const browser = await chromium.launch();
  const { promise: held, resolve: release } = Promise.withResolvers();
  try {
    const page = await collectionsPage(browser);
    await page.route("**/multi_search*", async (route) => {
      await held;
      await route.continue();
    });
    const request = page.waitForRequest("**/multi_search*");
    await opener(page).click();
    await request;
    await page.waitForFunction(() => {
      const line = document.querySelector("[data-search-panel] .search-progress");
      return line && Number(getComputedStyle(line, "::after").opacity) === 1;
    });
    await settled(panel(page));
    const loading = await panel(page).boundingBox();
    assert.ok(loading.height > 400, `opens at full height, got ${loading.height}`);

    release();
    await panel(page).locator("article").first().waitFor();
    assert.deepEqual(await panel(page).boundingBox(), loading);
    await page.waitForFunction(() => !document.querySelector("[data-search-panel] .search-progress"));
  } finally {
    release();
    await browser.close();
  }
});

test("rapid open and close settles in the last requested state", async () => {
  const browser = await chromium.launch();
  try {
    const page = await collectionsPage(browser);
    await opener(page).click();
    await button(page, "Close").click();
    await focused(opener(page));
    await page.keyboard.press("Enter");
    await focused(query(page));
    await settled(panel(page));
    const open = await panel(page).evaluate((element) => ({
      display: getComputedStyle(element).display,
      opacity: getComputedStyle(element).opacity,
      inert: element.inert,
    }));
    assert.deepEqual(open, { display: "flex", opacity: "1", inert: false });

    await page.keyboard.press("Escape");
    await focused(opener(page));
    await page.keyboard.press("Enter");
    await page.keyboard.press("Escape");
    await focused(opener(page));
    await settled(panel(page));
    assert.equal(await display(page), "none");
  } finally {
    await browser.close();
  }
});

test("reduced motion opens and closes the search without animating", async () => {
  const browser = await chromium.launch();
  try {
    const page = await collectionsPage(browser, { reducedMotion: "reduce" });
    await opener(page).click();
    assert.deepEqual(await transitions(panel(page)), []);
    await focused(query(page));
    await page.getByRole("dialog").locator("article").first().waitFor();
    assert.deepEqual(await transitions(panel(page).locator("[data-search-hits]")), []);
    await page.keyboard.press("Escape");
    assert.equal(await display(page), "none");
    await focused(opener(page));
  } finally {
    await browser.close();
  }
});

test("on phones the search fades over the page and closing leaves nothing in the page flow", async () => {
  const browser = await chromium.launch();
  try {
    const page = await collectionsPage(browser, { viewport: { width: 375, height: 800 }, hasTouch: true });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await opener(page).tap();
    assert.deepEqual(await transitions(panel(page)).then((names) => names.filter((name) => name !== "display")), [
      "opacity",
    ]);
    await page.getByRole("dialog").locator("article").first().waitFor();
    assert.deepEqual(await panel(page).boundingBox(), { x: 0, y: 0, width: 375, height: 800 });
    await button(page, "Close").tap();
    await settled(panel(page));
    assert.equal(await display(page), "none");
    assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), height);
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
    await opener(page).click();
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
