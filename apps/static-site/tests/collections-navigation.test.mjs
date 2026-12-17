// Run against a built Delft site and its IIIF output with SITE_URL set.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";
import covers from "../src/collection-covers.json" with { type: "json" };

const origin = process.env.SITE_URL || "http://localhost:3000";

test("featured navigation follows the overview and reaches nested collections by keyboard and touch", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/en/collections`, { waitUntil: "networkidle" });
    const headings = page.locator("main section[id] > h2 > a");
    await headings.first().waitFor();
    const expected = await headings.allTextContents();
    assert.ok(expected.length > 0);
    const toggle = page.getByRole("button", { name: "Featured collections", exact: true });
    await toggle.focus();
    await page.keyboard.press("Enter");
    const links = page.locator("li:visible > ul:visible > li > a");
    await links.first().waitFor();
    assert.deepEqual(await links.allTextContents(), expected);
    await page.keyboard.press("Tab");
    assert.ok(await links.first().evaluate((link) => document.activeElement === link));
    await page.keyboard.press("Escape");
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    assert.ok(await toggle.evaluate((button) => document.activeElement === button));

    await page.goto(`${origin}/en/collections/tresor`, { waitUntil: "networkidle" });
    await page.locator("main h1").waitFor();
    assert.equal(await page.locator("main h1").count(), 1);
    const delta = page.locator('main a[href="/en/collections/delta-archief"]').first();
    assert.match(await delta.innerText(), /6 collections/i);
    assert.equal(await page.locator("main section#delta-archief").count(), 0);

    const mobile = await browser.newPage({ viewport: { width: 375, height: 790 }, hasTouch: true });
    await mobile.goto(`${origin}/nl/collections/mgm-minerals-cabinet-1`, { waitUntil: "networkidle" });
    await mobile.getByRole("button", { name: "Menu", exact: true }).tap();
    const menu = mobile.getByRole("dialog", { name: "Menu" });
    await menu.getByRole("button", { expanded: false }).first().tap();
    const active = menu.locator('ul ul a[aria-current="location"]');
    assert.equal(await active.getAttribute("href"), "/nl/collections/mgm");
    await active.tap();
    await mobile.waitForURL("**/nl/collections/mgm");
    await menu.waitFor({ state: "hidden" });
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  } finally {
    await browser.close();
  }
});

test("MGM visitors can browse through a cabinet to an object and back", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 840 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/en/collections/mgm`, { waitUntil: "domcontentloaded" });
    const visit = async (path) => {
      await page.locator(`main a[href="/en/${path}"]`).first().tap();
      await page.waitForURL(`**/en/${path}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    };
    await visit("collections/mgm-minerals");
    const contents = page.getByRole("navigation", { name: "In Minerals" });
    await contents.waitFor();
    const cabinetSection = page.locator("main section#mgm-minerals-by-cabinet");
    await contents.locator('a[href="#mgm-minerals-by-cabinet"]').tap();
    await page.waitForURL("**#mgm-minerals-by-cabinet");
    assert.equal(await cabinetSection.locator("li a").count(), 27);
    await cabinetSection.getByRole("link", { name: "View all 27 collections" }).tap();
    await page.waitForURL("**/en/collections/mgm-minerals-by-cabinet");
    const cabinet = "collections/mgm-minerals-cabinet-1";
    await visit(cabinet);
    const objects = page.locator('main a[href^="/en/objects/"]');
    await objects.first().waitFor();
    assert.equal(await objects.count(), 24);
    await visit("objects/mgm-3035-856050");
    await visit(cabinet);
    await objects.first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("collection links share the localised route and long Dutch descriptions expand on mobile", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
    for (const path of ["/en/collections", "/nl/collections/64c2d30b-1002-4063-a4d0-299cb10c507e"]) {
      await page.goto(origin + path, { waitUntil: "networkidle" });
      const meta = (property) => page.locator(`meta[property="og:${property}"]`).getAttribute("content");
      assert.equal(new URL(await meta("url")).pathname, path);
      assert.ok(await meta("image"));
    }
    const more = page.getByRole("button", { name: "Lees meer", exact: true });
    await more.click();
    const less = page.getByRole("button", { name: "Toon minder", exact: true });
    await less.waitFor({ timeout: 3000 });
    assert.equal(await less.getAttribute("aria-expanded"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await less.click();
    await more.waitFor();
  } finally {
    await browser.close();
  }
});

test("MGM cabinet pagination stays on one line and reaches the last page", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 768, height: 900 }, reducedMotion: "reduce" });
    await page.goto(`${origin}/en/collections/mgm-minerals`, { waitUntil: "networkidle" });
    const section = page.locator("#mgm-minerals-by-cabinet");
    const next = section.getByRole("button", { name: "Next collections" });

    await next.waitFor();
    for (const width of [640, 768, 1360]) {
      await page.setViewportSize({ width, height: 900 });
      // ResizeObserver replaces the dot buttons as page offsets change. Read the live row in one frame.
      await section
        .getByRole("button", { name: `Collection page 1 of ${width < 1024 ? 14 : 9}`, exact: true })
        .waitFor();
      const tops = await section.evaluate((el) =>
        Array.from(
          el.querySelectorAll('button[aria-label^="Collection page "]'),
          (dot) => dot.getBoundingClientRect().top,
        ),
      );
      assert.equal(tops.length, 5);
      assert.equal(new Set(tops).size, 1);
    }
    for (let i = 2; i <= 9; i++) {
      await next.click();
      await section.locator(`[aria-current="true"][aria-label="Collection page ${i} of 9"]`).waitFor({ timeout: 3500 });
    }
    assert.ok(await next.isDisabled());
  } finally {
    await browser.close();
  }
});

test("the collections cover uses the selected scan at both crop sizes", async () => {
  const browser = await chromium.launch();
  try {
    const { featured } = covers;
    const page = await browser.newPage();
    await page.goto(`${origin}/en/collections`);
    for (const [width, crop] of [
      [1440, featured.crop],
      [390, featured.cropMobile],
    ]) {
      await page.setViewportSize({ width, height: 850 });
      const region = [crop.x, crop.y, crop.w, crop.h].join(",");
      const hero = page.locator(`[style*="background-image"][style*="${featured.painting}/${region}/"]`).filter({
        has: page.locator("h1"),
      });
      await hero.waitFor();
      const dimensions = await hero.evaluate(async (element) => {
        const image = new Image();
        image.src = getComputedStyle(element).backgroundImage.slice(5, -2);
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      });
      assert.deepEqual(dimensions, [crop.w, crop.h]);
    }
  } finally {
    await browser.close();
  }
});

test("collection descriptions replace the introduction and stay out of the sidebar", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/nl/collections`);
    const intro = "De Technische Universiteit Delft heeft in de loop van haar";
    assert.match(await page.locator("#facultaire-collecties").innerText(), new RegExp(intro));
    assert.match(await page.locator("#tresor").innerText(), /The Trésor includes historic books/);
    await page.goto(`${origin}/nl/collections/facultaire-collecties`, { waitUntil: "networkidle" });
    const main = page.locator("main");
    const text = await main.innerText();
    assert.ok(text.includes(intro));
    assert.ok(!text.includes("De historische collecties van TU Delft tonen"));
    assert.doesNotMatch(text, /^(Description|Beschrijving)$/im);
    await main.getByRole("button", { name: "Lees meer", exact: true }).first().click();
    assert.ok((await main.innerText()).includes("De collecties omvatten een grote verscheidenheid"));
    assert.equal(await main.getByText(new RegExp(intro)).count(), 1);
  } finally {
    await browser.close();
  }
});

test("object breadcrumbs show only an unambiguous collection path", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const trail = page.getByRole("navigation", { name: "Collection path" });
    await page.goto(`${origin}/en/objects/mgm-A16`, { waitUntil: "domcontentloaded" });
    await trail.waitFor();
    assert.deepEqual(await trail.locator("a").evaluateAll((links) => links.map((link) => link.pathname)), [
      "/en/collections",
      "/en/collections/mgm",
      "/en/collections/mgm-archive-excursion-guides",
    ]);
    assert.ok(await trail.locator('[aria-current="page"]').innerText());
    await page.goto(`${origin}/en/objects/mgm-3035-856050`, { waitUntil: "domcontentloaded" });
    await page.locator('main a[href="/en/collections/mgm-minerals-cabinet-1"]').first().waitFor();
    assert.equal(await trail.count(), 0);
  } finally {
    await browser.close();
  }
});
