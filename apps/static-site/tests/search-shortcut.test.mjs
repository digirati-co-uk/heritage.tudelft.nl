import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";
const engine = process.env.TEST_WEBKIT ? webkit : chromium;

test("Cmd-K opens the local search, preserves scope and selects an existing query", async () => {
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

test("Cmd-K opens the localised search page when the page has no search field", async () => {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/nl/about`, { waitUntil: "networkidle", timeout: 90000 });
    await page.keyboard.press("Meta+k");
    await page.waitForURL("**/nl/search");
    const input = page.getByRole("searchbox", { name: "Zoek", exact: true });
    await input.and(page.locator(":focus")).waitFor();
    await page.keyboard.type("Delft");
    await page.locator("article h3 a").first().focus();
    await page.keyboard.press("Meta+k");
    await input.and(page.locator(":focus")).waitFor();
    assert.equal(await input.inputValue(), "Delft");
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
    const dialog = page.getByRole("dialog", { name: "Search in collections" });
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
