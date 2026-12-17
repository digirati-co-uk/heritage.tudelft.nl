import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.SITE_URL || "http://localhost:3000";

test("switching filters cancels a slow batch and renders only the current selection", async () => {
  const browser = await chromium.launch();
  const { promise: blocked, resolve: release } = Promise.withResolvers();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/en/search`, { waitUntil: "networkidle", timeout: 90000 });
    const central = page.getByRole("checkbox", { name: /^Central Heritage Collection/ });
    const faculty = page.getByRole("checkbox", { name: /^Faculty Collections/ });
    await page.locator("article").first().waitFor();

    // Hold the first two batches until the third one finishes, independent of server speed.
    const slow = (request) =>
      request.url().includes("multi_search") && request.postData()?.includes("centrale-erfgoedcollectie");
    await page.route("**/multi_search*", async (route) => {
      if (slow(route.request())) await blocked;
      await route.continue();
    });
    const failed = [];
    page.on("requestfailed", (request) => {
      if (slow(request)) failed.push(request.failure()?.errorText);
    });
    const first = page.waitForRequest(slow);
    await central.check();
    await first;
    const second = page.waitForRequest(
      (request) => slow(request) && request.postData().includes("facultaire-collecties"),
    );
    await faculty.check();
    await second;
    const last = page.waitForResponse(
      (response) =>
        response.url().includes("multi_search") &&
        !slow(response.request()) &&
        response.request().postData()?.includes("facultaire-collecties"),
    );
    await central.uncheck();
    const { results } = await (await last).json();
    const hit = results[0].hits[0].document;
    await page.locator(`article h3 a[href="/en/${hit.slug}"]`).first().waitFor();
    release();
    await page.waitForLoadState("networkidle");
    assert.deepEqual(failed, ["net::ERR_ABORTED", "net::ERR_ABORTED"]);
    assert.equal(await central.isChecked(), false);
    assert.equal(await faculty.isChecked(), true);
    assert.equal(
      await page
        .getByRole("alert")
        .filter({ hasText: /unavailable/i })
        .count(),
      0,
    );
    assert.deepEqual(errors, []);
  } finally {
    release();
    await browser.close();
  }
});
