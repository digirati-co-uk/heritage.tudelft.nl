import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

test("Diamond opens from the exhibition contents and closes without the tap reaching the canvas", async () => {
  const browser = await (process.env.TEST_WEBKIT ? webkit : chromium).launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 840 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(15000);
    await page.goto(`${origin}/en/exhibitions/mgm-minerals-and-health`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Show table of contents" }).last().tap();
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

test("the inline mineral grid keeps the painting images until the zoom dialog opens", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(`${origin}/en/exhibitions/mgm-minerals-and-health#s7`, { waitUntil: "networkidle" });
    const grid = page.getByRole("button", { name: "View Minerals in the collection details" });
    await grid.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector("#s7 canvas") !== null);
    // The first painting is the first service upgraded by the serial loader.
    const service = "https://dlc.services/iiif-img/v3/7/39/504a6483-34ad-4779-9397-0bb5abfb9a95";
    const painting = `${service}/full/400,267/0/default.jpg`;
    if (!requests.includes(painting)) await page.waitForRequest(painting);
    assert.deepEqual(
      requests.filter((url) => url.startsWith(`${service}/`)),
      [painting],
    );
    // Resolve the service only once the static grid is painted, then keep
    // the zoom tile pending. The upper-left mineral has a white background.
    const info = Promise.withResolvers();
    const tile = Promise.withResolvers();
    await page.route(`${service}/**`, async (route) => {
      const url = route.request().url();
      if (url.endsWith("/info.json")) await info.promise;
      else if (url !== painting) await tile.promise;
      await route.continue().catch(() => {});
    });
    await grid.click();
    const canvas = page.locator('[role="dialog"] canvas').first();
    async function firstMineralVisible() {
      const screenshot = await canvas.screenshot();
      return page.evaluate(async (png) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.drawImage(img, -Math.floor(img.width * 0.035), -Math.floor(img.height * 0.32));
        return ctx.getImageData(0, 0, 1, 1).data[0] > 200;
      }, screenshot.toString("base64"));
    }
    try {
      const deadline = Date.now() + 10000;
      while (!(await firstMineralVisible())) {
        assert.ok(Date.now() < deadline, "the mineral grid did not paint");
      }
      const resolved = page.waitForResponse(`${service}/info.json`);
      info.resolve();
      await resolved;
      // Cover several frames while Atlas switches to tiled rendering.
      for (let frame = 0; frame < 6; frame++) {
        assert.ok(await firstMineralVisible(), "first mineral disappeared while waiting for a zoom tile");
      }
    } finally {
      info.resolve();
      tile.resolve();
    }
    await page.getByRole("button", { name: "Close image details" }).click();
  } finally {
    await browser.close();
  }
});

test("Irrigation Knowledge opens and reopens with no annotation selected", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    await page.goto(`${origin}/en/exhibitions/irrigation-knowledge`, { waitUntil: "networkidle" });
    const preview = page.getByRole("button", { name: "View Citarum River, then and now details" });
    const dialog = page.getByRole("dialog");
    const annotations = dialog.locator(".annotation-list-item");
    const selected = dialog.locator('.annotation-list-item[aria-current="step"]');
    await preview.click();
    await annotations.nth(1).waitFor();
    assert.equal(await selected.count(), 0);
    await annotations.nth(1).click();
    assert.equal(await selected.count(), 1);
    assert.equal(await annotations.nth(1).getAttribute("aria-current"), "step");
    await dialog.getByRole("button", { name: "Close image details" }).click();
    await dialog.waitFor({ state: "hidden" });
    await preview.click();
    await annotations.nth(1).waitFor();
    assert.equal(await selected.count(), 0);
  } finally {
    await browser.close();
  }
});
