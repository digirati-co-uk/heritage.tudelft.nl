import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });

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
