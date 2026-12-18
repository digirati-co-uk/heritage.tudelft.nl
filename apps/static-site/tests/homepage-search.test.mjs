import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

test("homepage sampling is balanced, stable across reloads and recoverable after failed shuffles", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const grid = page.locator("[data-homepage-search]");
    const cards = grid.locator("a");
    const shuffle = grid.getByRole("button", { name: "Shuffle" });
    async function links() {
      await cards.nth(5).waitFor();
      const paths = await cards.evaluateAll((els) => els.map((el) => el.pathname));
      assert.equal(new Set(paths).size, 6);
      assert.deepEqual([...new Set(paths.map((path) => path.split("/")[2]))].sort(), [
        "collections",
        "exhibitions",
        "objects",
        "publications",
      ]);
      return paths;
    }
    await page.goto(`${origin}/en`, { waitUntil: "domcontentloaded" });
    const initial = await links();
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.deepEqual(await links(), initial);
    await page.route("**/multi_search*", (route) => route.abort(), { times: 1 });
    await shuffle.click();
    await grid.getByRole("alert").waitFor();
    assert.deepEqual(await links(), initial);
    await shuffle.click();
    await page.locator('[data-homepage-search][aria-busy="false"]').waitFor();
    const shuffled = await links();
    assert.notDeepEqual(shuffled, initial);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}/nl`, { waitUntil: "domcontentloaded" });
    await grid.getByRole("button", { name: "Schud opnieuw" }).waitFor();
    assert.deepEqual(
      await links(),
      shuffled.map((path) => path.replace("/en/", "/nl/")),
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await browser.close();
  }
});
