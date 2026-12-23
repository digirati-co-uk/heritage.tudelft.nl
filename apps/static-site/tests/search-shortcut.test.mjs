import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const engine = process.env.TEST_WEBKIT ? webkit : chromium;

test("Cmd-K opens the search in place, preserves scope and selects an existing query", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    const url = `${origin}/en/collections/centrale-erfgoedcollectie`;
    await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
    const input = page.getByRole("searchbox", { name: "Search", exact: true });
    await page.keyboard.press("Meta+k");
    await input.and(page.locator(":focus")).waitFor();
    const scoped = page.waitForRequest(
      (r) =>
        r.url().includes("multi_search") &&
        r.postData()?.includes("centrale-erfgoedcollectie") &&
        r.postData()?.includes("prisma"),
    );
    await page.keyboard.type("prisma");
    await scoped;
    const link = page.locator("article h3 a").first();
    await link.waitFor();
    await link.focus();
    await page.keyboard.press("Meta+k");
    await input.and(page.locator(":focus")).waitFor();
    assert.equal(await input.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), "prisma");
    assert.equal(page.url(), url);
  } finally {
    await browser.close();
  }
});

test("Cmd-K opens the localised search on any page and focuses the field of the full search page", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(30000);
    await page.goto(`${origin}/nl/about`, { waitUntil: "networkidle", timeout: 90000 });
    const input = page.getByRole("searchbox", { name: "Zoek", exact: true });
    const focusedInput = input.and(page.locator(":focus"));
    await page.keyboard.press("Meta+k");
    await focusedInput.waitFor();
    const dialog = page.getByRole("dialog", { name: "Zoek", exact: true });
    await dialog.locator("article").first().waitFor();
    await page.keyboard.type("Delft");
    await dialog.locator("article mark").first().waitFor();
    await dialog.getByRole("link", { name: "Open volledige zoekpagina" }).click();
    await page.waitForURL("**/nl/search?*");
    await page.locator("article h3 a").first().focus();
    for (const press of [
      () => page.keyboard.press("Meta+k"),
      () => page.locator("[data-site-header] [data-search-trigger]:visible").click(),
    ]) {
      await press();
      await focusedInput.waitFor();
      assert.equal(await input.inputValue(), "Delft");
      assert.equal(await page.getByRole("dialog").count(), 0);
      await input.blur();
    }
  } finally {
    await browser.close();
  }
});

test("Cmd-K dismisses mobile filters and reopens retained results after Escape", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 810 }, reducedMotion: "reduce" });
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 90000 });
    const input = page.getByRole("searchbox", { name: "Search", exact: true });
    const dialog = page.getByRole("dialog", { name: "Search", exact: true });
    await page.keyboard.press("Meta+k");
    await input.and(page.locator(":focus")).waitFor();
    await input.fill("Delft");
    await dialog.locator("article").first().waitFor();
    await dialog.getByRole("button", { name: "Filters", exact: true }).click();
    const filters = dialog.getByRole("searchbox", { name: "Search in collections" });
    await filters.focus();
    await page.keyboard.press("Meta+k");
    await filters.waitFor({ state: "hidden" });
    await input.and(page.locator(":focus")).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.keyboard.press("Meta+k");
    await dialog.locator("article").first().waitFor();
    assert.equal(await input.inputValue(), "Delft");
  } finally {
    await browser.close();
  }
});

test("the search button leads to the full search page before the page is interactive and answers Space after", async () => {
  const browser = await engine.launch();
  try {
    const plain = await browser.newPage({ javaScriptEnabled: false });
    await plain.goto(`${origin}/nl/about`, { timeout: 90000 });
    await plain.locator("[data-site-header] [data-search-trigger]:visible").click();
    await plain.waitForURL("**/nl/search");

    const page = await browser.newPage();
    await page.goto(`${origin}/en/about`, { waitUntil: "networkidle", timeout: 90000 });
    await page.locator("[data-site-header] [data-search-trigger]:visible").focus();
    await page.keyboard.press("Space");
    const input = page.getByRole("searchbox", { name: "Search", exact: true });
    await input.and(page.locator(":focus")).waitFor();
    assert.equal(await input.inputValue(), "");
    assert.equal(new URL(page.url()).pathname, "/en/about");
  } finally {
    await browser.close();
  }
});

test("Cmd-K leaves the object sharing dialog in control", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/objects/009d29e8-e196-451f-8422-265b6ff27fb1`, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    await page.getByRole("button", { name: "Sharing options" }).first().click();
    const sharing = page.locator('[aria-modal="true"] [id^="headlessui-dialog-panel-"]');
    await sharing.waitFor();
    await page.keyboard.press("Meta+k");
    assert.equal(await page.locator("[data-search-panel][data-open]").count(), 0);
    assert.ok(await sharing.isVisible());
    await page.keyboard.press("Escape");
    await sharing.waitFor({ state: "hidden" });
  } finally {
    await browser.close();
  }
});

test("rotating a phone reclaims the header space while search is open", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle", timeout: 90000 });
    await page.keyboard.press("Meta+k");
    await page.getByRole("dialog", { name: "Search", exact: true }).waitFor();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => document.querySelector("[data-search-panel]")?.getBoundingClientRect().top === 8);
  } finally {
    await browser.close();
  }
});
