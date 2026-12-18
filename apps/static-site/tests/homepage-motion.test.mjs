import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const grid = "[data-homepage-search]";

// Simulate two entirely different batches, independent of the current index and image servers.
async function mockCards(page) {
  let batch = "initial";
  await page.route("**/multi_search*", async (route) => {
    const { searches } = route.request().postDataJSON();
    const results = searches.map(({ filter_by }) => {
      const type = filter_by.split(":=")[1];
      return {
        hits: Array.from({ length: 6 }, (_, index) => {
          const id = `${batch}-${type}-${index}`;
          return {
            document: { id, slug: `objects/${id}`, type, label: id, thumbnail: `${origin}/test-cover/${id}.svg` },
          };
        }),
      };
    });
    await route.fulfill({ json: { results } });
  });
  return () => {
    batch = "shuffled";
  };
}

for (const { animate, reduce } of [
  { animate: true, reduce: false },
  { animate: false, reduce: false },
  { animate: true, reduce: true },
]) {
  test(`homepage with animateShuffle=${animate}, reduced motion=${reduce} waits for images and swaps cards without moving the grid`, async () => {
    const browser = await chromium.launch();
    const { promise: pending, resolve: release } = Promise.withResolvers();
    try {
      const page = await browser.newPage({
        viewport: { width: 1360, height: 900 },
        reducedMotion: reduce ? "reduce" : "no-preference",
      });
      await page.route("https://**/*", (route) =>
        route.request().resourceType() === "image" ? route.abort() : route.continue(),
      );
      const nextBatch = await mockCards(page);
      if (!animate) {
        // Override the server-supplied block setting for this tab only.
        await page.route(`${origin}/en`, async (route) => {
          const response = await route.fetch({ timeout: 90000 });
          const body = (await response.text()).replaceAll(/(animateShuffle\\?":)true/g, "$1false");
          await route.fulfill({ response, body });
        });
      }
      await page.route("**/test-cover/*", async (route) => {
        await pending;
        await route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="teal"/></svg>',
        });
      });
      await page.goto(`${origin}/en`, { waitUntil: "domcontentloaded", timeout: 90000 });
      const section = page.locator(grid);
      const image = section.locator("img").first();
      await section.getByRole("link").nth(5).waitFor();
      await image.waitFor({ state: "attached" });
      assert.equal(await image.evaluate((el) => getComputedStyle(el).opacity), "0");
      await section.evaluate((el) => {
        window.motion = { fades: 0, swaps: [] };
        const record = (event) => {
          if (event.target.tagName === "IMG") {
            if (event.propertyName === "opacity" || event.animationName) window.motion.fades++;
          } else if (!event.target.closest("button")) {
            window.motion.swaps.push(event.timeStamp);
          }
        };
        el.addEventListener("transitionstart", record);
        el.addEventListener("animationstart", record);
      });
      release();
      await page.waitForFunction(
        (selector) =>
          [...document.querySelectorAll(`${selector} img`)].every(
            (el) => el.complete && el.naturalWidth && getComputedStyle(el).opacity === "1",
          ),
        grid,
      );
      assert.equal(await page.evaluate(() => window.motion.fades > 0), !reduce);
      const before = await section.boundingBox();
      assert.equal(await section.locator("img").count(), 6);
      nextBatch();
      await section.evaluate(() => {
        window.motion.swaps = [];
      });
      await section.getByRole("button", { name: "Shuffle" }).click();
      await section.locator('a[href*="shuffled-"]').nth(5).waitFor();
      await section.evaluate(async (el) => {
        await new Promise(requestAnimationFrame);
        await Promise.allSettled(el.getAnimations({ subtree: true }).map((animation) => animation.finished));
      });
      assert.equal(await section.getByRole("link").count(), 6);
      assert.deepEqual(await section.boundingBox(), before);
      const starts = await page.evaluate(() => window.motion.swaps);
      if (animate && !reduce)
        assert.ok(Math.max(...starts) - Math.min(...starts) > 30, "Cards should start moving at different times");
      else assert.equal(starts.length, 0);
    } finally {
      release();
      await browser.close();
    }
  });
}

test("missing and failed covers show category watermarks without hiding the card links", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route("**/multi_search*", (route) => {
      const results = route
        .request()
        .postDataJSON()
        .searches.map(({ filter_by }) => {
          const type = filter_by.split(":=")[1];
          return {
            hits: [0, 1].map((index) => {
              const id = `${type}-${index}`;
              return {
                document: {
                  id,
                  slug: `objects/${id}`,
                  type,
                  label: id,
                  thumbnail: index ? `${origin}/missing-cover.jpg` : undefined,
                },
              };
            }),
          };
        });
      return route.fulfill({ json: { results } });
    });
    await page.route("**/missing-cover.jpg", (route) => route.abort());
    await page.goto(`${origin}/en`, { waitUntil: "domcontentloaded", timeout: 90000 });
    const section = page.locator(grid);
    const watermarks = section.locator(".cut-corners svg[aria-hidden=true] path");
    await watermarks.nth(5).waitFor({ state: "attached" });
    assert.equal(new Set(await watermarks.evaluateAll((paths) => paths.map((path) => path.getAttribute("d")))).size, 4);
    assert.equal(await section.getByRole("link").count(), 6);
    assert.equal(await section.locator("img").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await browser.close();
  }
});
