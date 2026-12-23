/// <reference lib="dom" />
import { expect, test } from "@playwright/test";

const SHOTS = "docs/screenshots";

test.describe.configure({ mode: "serial" });

test.describe("mobile (390 px)", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });

  test("import, generate, scan and delete", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("No books yet")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/005-library-import-390.png` });

    await page.getByRole("button", { name: "Import" }).click();
    await expect(page.getByRole("link", { name: /The Sea and the Sky/ })).toBeVisible();
    await expect(page.getByText("2 chapters · 0 cards")).toBeVisible();

    await page.getByRole("link", { name: /The Sea and the Sky/ }).click();
    const tides = page.getByTestId("chapter").first();
    await expect(tides.getByTestId("status")).toHaveText("not read");
    await expect(tides.getByRole("button", { name: "I finished this → Generate" })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/005-chapters-390.png` });

    await tides.getByRole("button", { name: "I finished this → Generate" }).click();
    await expect(tides.getByTestId("status")).toHaveText("generated", { timeout: 20_000 });
    await expect(tides).toContainText("5 cards");
    await expect(tides.getByRole("button", { name: "Generate more" })).toBeVisible();
    await expect(tides).toContainText("near-duplicates");

    await tides.getByRole("link", { name: /Scan cards/ }).click();
    await expect(page.getByTestId("card-count")).toHaveText("5 cards · ~2 min to scan");
    await expect(page.getByTestId("card")).toHaveCount(5);

    const thumb = page.getByTestId("card").locator("img").first();
    await expect(thumb).toBeVisible();
    await expect(thumb).toHaveAttribute("alt", "Figure 1: Tide height over one month");
    await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0))).toBeGreaterThan(0);
    const box = await thumb.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(80);
    expect(box?.height).toBeGreaterThanOrEqual(80);
    await page.screenshot({ path: `${SHOTS}/005-scan-390.png`, fullPage: true });

    await page.getByRole("button", { name: /^Delete card/ }).first().click();
    await expect(page.getByTestId("card-count")).toHaveText("4 cards · ~2 min to scan");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("card-count")).toHaveText("5 cards · ~2 min to scan");

    await page.getByRole("button", { name: /^Delete card/ }).first().click();
    await expect(page.getByTestId("card-count")).toHaveText("4 cards · ~2 min to scan");
    await page.waitForTimeout(5600);
    await page.reload();
    await expect(page.getByTestId("card")).toHaveCount(4);

    await page.goto("/");
    await expect(page.getByText("2 chapters · 4 cards")).toBeVisible();
  });

  test("tap targets are at least 44 px and nothing overflows horizontally", async ({ page }) => {
    for (const path of ["/", "/books/sea-and-sky", "/books/sea-and-sky/chapters/1"]) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} overflows horizontally`).toBeLessThanOrEqual(0);
      for (const control of await page.locator("button, a").all()) {
        const box = await control.boundingBox();
        if (box) expect(box.height, `${path}: ${await control.innerText()}`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("switching a chapter out of review drops its new cards from the home count, and back", async ({ page }) => {
    const due = async () => Number((await page.getByRole("heading", { name: /^Review \(/ }).innerText()).match(/\((\d+) due\)/)?.[1]);
    await page.goto("/");
    const before = await due();
    await page.goto("/books/sea-and-sky");
    const first = page.getByTestId("chapter").first();
    const cards = Number((await first.innerText()).match(/(\d+) cards/)?.[1]);
    const toggle = first.getByRole("switch");
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expect(first).toContainText("Not in review");
    await page.screenshot({ path: `${SHOTS}/011-chapters-review-switch-390.png`, clip: { x: 0, y: 0, width: 390, height: 360 } });
    await page.goto("/");
    expect(await due()).toBe(Math.max(0, before - cards));
    await page.goto("/books/sea-and-sky");
    await page.getByTestId("chapter").first().getByRole("switch").click();
    await expect(page.getByTestId("chapter").first()).toContainText("In review");
    await page.goto("/");
    expect(await due()).toBe(before);
  });

  test("the card-language select defaults to English, shows the hint, and is a 44 px target", async ({ page }) => {
    await page.goto("/books/sea-and-sky");
    const select = page.getByLabel("Card language:");
    await expect(select).toHaveValue("en");
    await expect(page.getByText("Applies to cards generated from now on")).toBeVisible();
    expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await select.selectOption("zh-HK");
    await page.reload();
    await expect(page.getByLabel("Card language:")).toHaveValue("zh-HK");
    await page.getByLabel("Card language:").selectOption("en");
    await page.reload();
    await expect(page.getByLabel("Card language:")).toHaveValue("en");
  });

  test("serves figures from the book directory only", async ({ request }) => {
    const ok = await request.get("/api/figures/sea-and-sky/figures/tide%20chart.png");
    expect(ok.status()).toBe(200);
    expect(ok.headers()["content-type"]).toBe("image/png");
    expect((await request.get("/api/figures/sea-and-sky/figures/leak.png")).status()).toBe(404);
  });

  test("rejects figure path traversal", async ({ request }) => {
    expect((await request.get("/api/figures/sea-and-sky/..%2F..%2Fflashcards.sqlite")).status()).toBe(404);
    expect((await request.get("/api/figures/sea-and-sky/figures/none.png")).status()).toBe(404);
    expect((await request.get("/api/figures/nope/x.png")).status()).toBe(404);
  });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("scan screen at desktop width", async ({ page }) => {
    await page.goto("/books/sea-and-sky/chapters/1");
    await expect(page.getByTestId("card")).toHaveCount(4);
    await page.screenshot({ path: `${SHOTS}/005-scan-desktop.png` });
  });
});
