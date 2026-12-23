/// <reference lib="dom" />
import { expect, test } from "@playwright/test";

const SHOTS = "docs/screenshots";

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

// Runs after flow.spec.ts: chapter 1 already has 4 cards; generating chapter 2 brings the deck to 13.
test("generate to 13 cards, review the 10-new-card limit by keyboard, see progress", async ({ page }) => {
  await page.goto("/books/sea-and-sky");
  const winds = page.getByTestId("chapter").nth(1);
  await winds.getByRole("button", { name: "I finished this → Generate" }).click();
  await expect(winds.getByTestId("status")).toHaveText("generated", { timeout: 20_000 });
  await expect(winds).toContainText("9 cards");

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Review (10 due)" })).toBeVisible();
  await expect(page.getByTestId("home-counters")).toHaveText("New 0/10 · Reviews 0/60");
  await expect(page.getByTestId("book-progress")).toHaveText("0 of 13 reviewed · 0 mature");
  await page.screenshot({ path: `${SHOTS}/006-home-before-390.png` });

  await page.getByRole("link", { name: "Start review" }).click();
  await expect(page.getByTestId("counters")).toHaveText("New 0/10 · Reviews 0/60");
  await expect(page.getByTestId("answer")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/006-review-front-390.png` });

  let shotFigure = false;
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByTestId("review-card")).toBeVisible();
    await expect(page.getByTestId("review-card").locator("img")).toHaveCount(0); // a figure never shows before the reveal
    await page.keyboard.press("Space");
    await expect(page.getByTestId("answer")).toBeVisible();
    if (i === 1) {
      await expect(page.getByRole("button", { name: /^Good, next in \d+m$/ })).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/006-review-answer-390.png` });
    }
    const figure = page.getByTestId("answer").locator("img");
    if (!shotFigure && (await figure.count()) > 0) {
      shotFigure = true;
      await expect(page.getByTestId("answer").locator("figcaption")).toHaveCount(0); // the caption is the quote just below; not shown twice
      await expect.poll(() => figure.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0))).toBeGreaterThan(0);
      const box = await figure.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(80);
      expect(box?.height).toBeGreaterThanOrEqual(80);
      await page.screenshot({ path: `${SHOTS}/006-review-figure-390.png`, fullPage: true });
    }
    await page.keyboard.press("4"); // Easy: graduates the card, so it does not come back in this pass
    await expect(page.getByTestId("counters")).toHaveText(`New ${i}/10 · Reviews 0/60`);
  }
  expect(shotFigure).toBe(true);

  await expect(page.getByRole("heading", { name: "All done for today" })).toBeVisible();
  await expect(page.getByTestId("limit-reached")).toContainText("New-card limit reached (10/10)");
  await expect(page.getByTestId("limit-reached")).toContainText("3 more new cards");
  await page.screenshot({ path: `${SHOTS}/006-review-done-390.png` });

  // grades are stored on the device first and sent right after; wait until the server has all ten
  await expect.poll(async () => (await (await page.request.get("/api/review/today")).json()).counters.newDone).toBe(10);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Review (0 due)" })).toBeVisible();
  await expect(page.getByText("All caught up")).toBeVisible();
  await expect(page.getByTestId("home-counters")).toHaveText("New 10/10 · Reviews 0/60");
  await expect(page.getByTestId("book-progress")).toHaveText("10 of 13 reviewed · 0 mature");
  await expect(page.getByTestId("streak")).toHaveText("Streak: 1 day");
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
  await page.screenshot({ path: `${SHOTS}/006-home-after-390.png` });
});

test("tap targets and overflow on the review screen", async ({ page }) => {
  await page.goto("/review");
  await expect(page.getByTestId("counters")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const control of await page.locator("button, a").all()) {
    const box = await control.boundingBox();
    if (box) expect(box.height, await control.innerText()).toBeGreaterThanOrEqual(44);
  }
});
