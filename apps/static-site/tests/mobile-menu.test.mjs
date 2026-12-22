// Run against a running Delft site with SITE_URL set.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

const animations = (locator) =>
  locator.evaluate((element) =>
    element.getAnimations().map((animation) => animation.animationName ?? animation.transitionProperty),
  );

test("mobile menu drops from the top, nests the featured collections and lifts away on close", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, hasTouch: true });
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/en/collections/mgm-minerals-cabinet-1`, { waitUntil: "networkidle" });
    const trigger = page.getByRole("button", { name: "Menu", exact: true });
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    await trigger.tap();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await menu.waitFor();
    assert.deepEqual(await animations(menu), ["menu-drop"]);
    assert.equal(await trigger.getAttribute("aria-expanded"), "true");
    await menu.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));

    // Anchored to the top edge across the full width, with the close button where the menu button was.
    const [box, triggerBox, closeBox] = await Promise.all([
      menu.boundingBox(),
      trigger.boundingBox(),
      menu.getByRole("button", { name: "Close", exact: true }).boundingBox(),
    ]);
    assert.equal(box.y, 0);
    assert.equal(box.x, 0);
    assert.equal(box.width, 375);
    assert.ok(box.height < 800, "the page stays visible beneath the menu");
    assert.ok(Math.abs(closeBox.x - triggerBox.x) <= 1 && Math.abs(closeBox.y - triggerBox.y) <= 1);

    // The featured collections sit one level in, on a rule that marks them as part of Collections.
    const collections = menu.getByRole("link", { name: "Collections", exact: true });
    const toggle = menu.getByRole("button", { name: "Featured collections" });
    await toggle.tap();
    assert.equal(await toggle.getAttribute("aria-expanded"), "true");
    const subtree = menu.locator(`[id="${await toggle.getAttribute("aria-controls")}"]`);
    await subtree.waitFor();
    // Compare where the label text starts, not the link boxes, which include their padding.
    const text = (link) =>
      link.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect();
      });
    const [parentBox, firstChild] = await Promise.all([text(collections), text(subtree.getByRole("link").first())]);
    assert.ok(firstChild.x > parentBox.x + 8, "children are indented");
    assert.ok(firstChild.y > parentBox.y, "children follow their parent");
    assert.notEqual(await subtree.evaluate((list) => getComputedStyle(list).borderInlineStartWidth), "0px");
    const current = subtree.locator('a[aria-current="location"]');
    assert.equal(await current.getAttribute("href"), "/en/collections/mgm");
    assert.notEqual(
      await current.evaluate((link) => getComputedStyle(link).borderInlineStartColor),
      await subtree
        .locator("a:not([aria-current])")
        .first()
        .evaluate((link) => getComputedStyle(link).borderInlineStartColor),
      "the current branch is marked on the rule",
    );

    // Every control in the menu has a name.
    await menu.getByRole("link", { name: "Nederlands", exact: true }).waitFor();
    await menu.getByRole("button", { name: "Search", exact: true }).waitFor();

    // Escape peels the subtree first, then lifts the menu away and returns focus to the menu button.
    await page.keyboard.press("Escape");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.ok(await menu.isVisible());
    await page.keyboard.press("Escape");
    assert.deepEqual(await animations(menu), ["menu-lift"]);
    assert.ok(await menu.isVisible(), "still on screen while the exit plays");
    await menu.waitFor({ state: "hidden" });
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    assert.ok(await trigger.evaluate((button) => document.activeElement === button));

    // Tapping below the menu closes it too.
    await trigger.tap();
    await menu.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
    await page.touchscreen.tap(187, 780);
    await menu.waitFor({ state: "hidden" });

    // Search takes the menu's place with the field ready to type, and closes back to the header.
    await trigger.tap();
    await menu.getByRole("button", { name: "Search", exact: true }).tap();
    assert.equal(await menu.isVisible(), false);
    const search = page.getByRole("dialog", { name: "Search", exact: true });
    const input = search.getByRole("searchbox", { name: "Search", exact: true });
    await input.and(page.locator(":focus")).waitFor();
    await search.getByRole("button", { name: "Close", exact: true }).tap();
    await page.locator("[data-site-header] [data-search-trigger]:focus").waitFor();
  } finally {
    await browser.close();
  }
});

test("mobile menu appears without motion when reduced motion is requested", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 }, reducedMotion: "reduce" });
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await menu.waitFor();
    assert.deepEqual(await animations(menu), []);
    await menu.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal(await menu.isVisible(), false);
  } finally {
    await browser.close();
  }
});
