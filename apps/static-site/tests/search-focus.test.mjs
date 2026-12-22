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
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    const opener = button(page.locator("main"), "Search collections");
    await opener.click();
    await focused(query(page));
    await query(page).fill("Delft");
    await first(dialog).waitFor();
    await focused(query(page));
    await query(page).fill("Bauernfeind");
    await query(page).press("Enter");
    await focused(first(dialog));
    assert.match(await first(dialog).innerText(), /Bauernfeind/i);
    // The controls follow the field in order, and tabbing back from the field wraps to the end of the results.
    const filters = button(dialog, "Filters");
    await query(page).focus();
    for (const control of [
      button(dialog, "Clear search query"),
      button(dialog, "Search"),
      filters,
      dialog.getByRole("link", { name: "Open full search" }),
      button(dialog, "Close"),
    ]) {
      // Safari skips buttons and links on Tab by default, but the dialog moves focus itself.
      await page.keyboard.press("Tab");
      await focused(control);
    }
    await query(page).focus();
    await page.keyboard.press("Shift+Tab");
    assert.ok(await dialog.evaluate((element) => element.contains(document.activeElement)));
    await filters.focus();
    await page.keyboard.press("Enter");
    await dialog.getByRole("searchbox", { name: "Search in collections" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await focused(opener);
    await page.keyboard.press("Enter");
    await focused(query(page));
    assert.equal(await query(page).inputValue(), "Bauernfeind");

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

test("mobile submit moves into results and closing returns to the page action", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle" });
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    const opener = button(page, "Search this collection");
    await opener.tap();
    await query(page).fill("Arseen");
    await button(dialog, "Search").tap();
    await focused(first(dialog));
    await button(dialog, "Close").tap();
    await focused(opener);
    await opener.tap();
    await focused(query(page));
    assert.equal(await query(page).inputValue(), "Arseen");
    await first(dialog).waitFor();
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

test("mobile search remains dismissible when search fails to initialise", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    await page.route("**/meta/search/manifests.schema.json", (route) => route.abort());
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "networkidle" });
    const opener = button(page, "Search this collection");
    await opener.tap();
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    await dialog.getByRole("alert").waitFor({ timeout: 6000 });
    await button(dialog, "Filters").tap();
    await button(dialog, "Close").tap();
    await dialog.waitFor({ state: "hidden" });
    await focused(opener);
  } finally {
    await browser.close();
  }
});

test("a query is kept for the page and reopens formatted results", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    page.setDefaultTimeout(10000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 60000 });
    await page.keyboard.press("Meta+k");
    await query(page).fill("Rubelliet");
    await query(page).press("Enter");
    await focused(first(page));
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.locator("main section#tresor").evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
    await page.keyboard.press("Meta+k");
    assert.equal(await query(page).inputValue(), "Rubelliet");
    const row = page.getByRole("dialog").locator("article").first();
    await row.locator("sub").first().waitFor();
    assert.deepEqual(await row.locator("sub").allTextContents(), ["3", "6", "3", "3", "6", "18", "4"]);
    assert.equal(await row.locator("p mark").first().textContent(), "Rubelliet");
    assert.equal(await row.locator("p a").count(), 0);
  } finally {
    await browser.close();
  }
});

test("on phones the search fills the area above the keyboard from the first tap", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 90000 });
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    // iOS only raises the keyboard when the field is focused before the tap has been handled.
    const focusedDuringTap = await page
      .locator("main")
      .getByRole("button", { name: "Search collections" })
      .evaluate((element) => {
        element.click();
        return document.activeElement?.matches("[data-search-panel] input[type=search]");
      });
    assert.equal(focusedDuringTap, true);
    // Desktop test engines don't summon a software keyboard. Simulate Android's
    // viewport resize and the additional offset when Safari pans to a field.
    async function keyboard(height, top = 0) {
      await page.evaluate(
        ({ height, top }) => {
          Object.defineProperties(visualViewport, {
            height: { configurable: true, value: height },
            offsetTop: { configurable: true, value: top },
          });
          visualViewport.dispatchEvent(new Event(top ? "scroll" : "resize"));
        },
        { height, top },
      );
      await page.waitForFunction(
        ({ height, top }) => {
          const rect = document.querySelector("[data-search-panel]").getBoundingClientRect();
          return Math.abs(rect.top - top) < 1 && Math.abs(rect.height - height) < 1;
        },
        { height, top },
      );
      const input = await query(page).boundingBox();
      const close = await button(dialog, "Close").boundingBox();
      assert.ok(
        Math.abs(input.y - top) <= 1 && Math.abs(close.y - top) <= 1,
        `field ${input.y}, close ${close.y}, top ${top}`,
      );
    }
    await keyboard(470);
    // Results are there before anything is typed, and nothing of the page shows around them.
    await dialog.locator("article").first().waitFor();
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector("[data-search-backdrop]")).opacity === "1",
    );
    const list = dialog.locator("section[aria-label='Search results']");
    const browse = await list.boundingBox();
    assert.ok(browse.height > 470 * 0.7);
    await query(page).fill("Delft");
    await dialog.locator("article mark").first().waitFor();
    assert.deepEqual(await list.boundingBox(), browse, "typing does not move the results");
    await keyboard(470, 55);
    await button(dialog, "Clear search query").tap();
    await focused(query(page));

    // Scrolling the results puts the keyboard away without leaving the dialog.
    await list.evaluate((element) => element.dispatchEvent(new Event("touchmove", { bubbles: true })));
    await focused(dialog);
    await button(dialog, "Filters").tap();
    await dialog.getByRole("searchbox", { name: "Search in collections" }).focus();
    await keyboard(380);
    await keyboard(844);
  } finally {
    await browser.close();
  }
});
