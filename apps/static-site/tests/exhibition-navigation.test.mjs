import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

test("Diamond opens from the exhibition contents and closes without a second tap reaching the canvas", async () => {
  const browser = await (process.env.TEST_WEBKIT ? webkit : chromium).launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 840 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(15000);
    await page.goto(`${origin}/en/exhibitions/mgm-minerals-and-health`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Show table of contents" }).first().tap();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("link", { name: "Diamond" }).tap();
    await page.waitForURL("**#s1");
    await page.waitForFunction(() => Math.abs(document.getElementById("s1")?.getBoundingClientRect().top) < 80);
    await page.getByRole("button", { name: "View Diamond details" }).tap();
    const link = dialog.getByRole("link", { name: "View object" });
    const destination = new URL(await link.getAttribute("href"), origin);
    assert.equal(destination.pathname, "/en/objects/mgm-7177-1053660");
    assert.match(destination.searchParams.get("c"), /\/canvas\/c\/1$/);
    assert.ok(
      await link.evaluate((a) => Number.parseFloat(getComputedStyle(a.parentElement.parentElement).paddingLeft) > 0),
    );
    await dialog.getByRole("button", { name: "Close image details" }).tap();
    await dialog.waitFor({ state: "hidden" });
    // Allow a delayed compatibility click on touch devices to surface.
    await page.waitForTimeout(450);
    assert.equal(await dialog.count(), 0);
    assert.equal(new URL(page.url()).hash, "#s1");
  } finally {
    await browser.close();
  }
});
