import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { chromium, devices, webkit } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

for (const [browserType, device, slug, query, filename] of [
  [chromium, {}, "005bdc46-ab9d-460e-a9fe-42cc8602e7b9", "", "005bdc46-ab9d-460e-a9fe-42cc8602e7b9"],
  [webkit, devices["iPhone 13"], "th-mededelingen-1960-61", "?id=5", "th-mededelingen-1960-61-p6"],
]) {
  test(`image downloads keep the object open in ${browserType.name()}`, async () => {
    const browser = await browserType.launch();
    try {
      const page = await browser.newPage(device);
      await page.goto(`${origin}/en/objects/${slug}${query}`, { waitUntil: "domcontentloaded" });
      const buttons = page.getByRole("button", { name: /^Current image/ });
      await buttons.first().waitFor();
      const url = page.url();
      const width = (await buttons.first().innerText()).match(/\((\d+) x/)[1];
      for (const [index, size] of [`${width}px`, "max"].entries()) {
        const [download] = await Promise.all([page.waitForEvent("download"), buttons.nth(index).click()]);
        assert.equal(download.suggestedFilename(), `${filename}-${size}.jpg`);
        const bytes = await readFile(await download.path());
        assert.equal(bytes.readUInt16BE(), 0xffd8);
        assert.equal(page.url(), url);
      }
      await page.route("**/full/max/0/default.jpg", (route) => route.fulfill({ status: 503 }));
      await buttons.nth(1).click();
      const fallback = page.getByRole("link", { name: "Open image", exact: true });
      await fallback.waitFor();
      assert.match(await fallback.getAttribute("href"), /\/full\/max\/0\/default.jpg$/);
      assert.equal(await buttons.nth(1).isEnabled(), true);
    } finally {
      await browser.close();
    }
  });
}
