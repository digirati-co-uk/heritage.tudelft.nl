import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const engine = process.env.TEST_WEBKIT ? webkit : chromium;
const query = (page) => page.getByRole("searchbox", { name: "Search", exact: true });
const button = (page, name) => page.getByRole("button", { name, exact: true });
const first = (page) => page.locator("article h3 a").first();

async function focused(locator) {
  await locator.and(locator.page().locator(":focus")).waitFor({ timeout: 6500 });
}

test("floating search keeps keyboard focus inside until dismissed and restores the opener", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 90000 });
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await query(page).fill("Delft");
    await first(dialog).waitFor();
    await focused(query(page));
    await query(page).fill("Bauernfeind");
    await query(page).press("Enter");
    await focused(first(dialog));
    assert.match(await first(dialog).innerText(), /Bauernfeind/i);
    const filters = button(dialog, "Filters");
    await filters.focus();
    await page.keyboard.press("Tab");
    await focused(button(dialog, "Close"));
    await page.keyboard.press("Shift+Tab");
    await focused(filters);
    await page.keyboard.press("Enter");
    await dialog.getByRole("searchbox", { name: "Search in collections" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await focused(query(page));
    assert.equal(await query(page).inputValue(), "Bauernfeind");
    await button(page, "Filters").click();
    await focused(button(dialog, "Close filters"));
    await button(dialog, "Close").click();
    await focused(button(page, "Filters"));

    // Leave the form before the debounced query completes.
    await query(page).fill("Arseen");
    await query(page).press("Enter");
    await page.keyboard.press("Tab");
    await dialog
      .locator("article h3 a")
      .filter({ hasText: /Arseen/i })
      .first()
      .waitFor({ timeout: 6000 });
    await focused(button(dialog, "Clear search query"));
  } finally {
    await browser.close();
  }
});

test("mobile submit moves into results and closing returns to the visible query", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle" });
    await button(page, "Expand search").tap();
    await query(page).fill("Arseen");
    await button(page, "Search").tap();
    await focused(first(page));
    await button(page, "Close").tap();
    await focused(query(page));
    assert.equal(await query(page).inputValue(), "Arseen");
    await query(page).tap();
    await first(page).waitFor();
    await button(page, "Clear search query").tap();
    await button(page, "Close").tap();
    await focused(button(page, "Expand search"));
  } finally {
    await browser.close();
  }
});

test("full search supports submitting, clearing and empty results without trapping the page", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/search`, { waitUntil: "networkidle" });
    await query(page).fill("Delft");
    await first(page).waitFor();
    await focused(query(page));
    await button(page.locator("main"), "Search").click();
    await focused(first(page));
    await button(page, "Clear search query").click();
    await focused(query(page));
    await query(page).fill("zzzzzzzzzzqqqqqxxxx");
    await query(page).press("Enter");
    await focused(page.getByText("No results found", { exact: true }));
    assert.equal(await page.getByRole("dialog").count(), 0);
  } finally {
    await browser.close();
  }
});

test("mobile filters remain dismissible when search fails to initialise", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    await page.route("**/meta/search/manifests.schema.json", (route) => route.abort());
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle" });
    await button(page, "Filters").tap();
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
    await dialog.getByRole("alert").waitFor({ timeout: 6000 });
    await focused(button(dialog, "Close"));
    await button(dialog, "Close").tap();
    await focused(button(page, "Filters"));
  } finally {
    await browser.close();
  }
});

test("a hero query stays visible when docked and reopens formatted results", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(10000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    await query(page).fill("Rubelliet");
    await query(page).press("Enter");
    await focused(first(page));
    await page.keyboard.press("Escape");
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
    await page.waitForFunction(
      (input) => {
        const rect = input.getBoundingClientRect();
        return rect.width > 0 && rect.top > innerHeight / 2 && rect.bottom <= innerHeight;
      },
      await query(page).elementHandle(),
    );
    assert.equal(await query(page).inputValue(), "Rubelliet");
    await query(page).click();
    const row = page.getByRole("dialog").locator("article").first();
    await row.locator("sub").first().waitFor();
    assert.deepEqual(await row.locator("sub").allTextContents(), ["3", "6", "3", "3", "6", "18", "4"]);
    assert.equal(await row.locator("p mark").first().textContent(), "Rubelliet");
    assert.equal(await row.locator("p a").count(), 0);
  } finally {
    await browser.close();
  }
});
