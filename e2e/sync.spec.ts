/// <reference lib="dom" />
import { expect, type Page, test } from "@playwright/test";
import Database from "better-sqlite3";

const SHOTS = "docs/screenshots";
const DB = process.env.E2E_DB ?? "";

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
test.describe.configure({ mode: "serial" });

// Runs after flow.spec.ts (chapter 2 generated -> 12 cards). Start from a deck nobody has reviewed yet.
test.beforeAll(() => {
  const db = new Database(DB);
  db.pragma("busy_timeout = 5000");
  db.exec("delete from review_state; delete from review_log");
  db.close();
});

async function grade(page: Page, key: string): Promise<void> {
  await expect(page.getByTestId("review-card")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("answer")).toBeVisible();
  await page.keyboard.press(key);
}

test("manifest is installable and the service worker takes control", async ({ page }) => {
  await page.goto("/");
  const manifestUrl = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifestUrl).toBe("/manifest.webmanifest");
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/review", theme_color: "#1d4ed8" });
  const sizes = manifest.icons.map((icon: { sizes: string; purpose?: string }) => `${icon.sizes}${icon.purpose ? ` ${icon.purpose}` : ""}`);
  expect(sizes).toEqual(["192x192", "512x512", "512x512 maskable"]);
  for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200);

  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/\/$/);
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
});

test("grade offline, reload offline, sync when back online", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state);
  await page.reload();
  await page.getByRole("link", { name: "Start review" }).click();
  await expect(page.getByTestId("counters")).toHaveText("New 0/10 · Reviews 0/60");
  await expect(page.getByText(/^1 \/ 10 · new$/)).toBeVisible();
  // today's queue was stored by the service worker while we were online
  await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBeGreaterThan(0);

  await context.setOffline(true);
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/007-offline-390.png` });

  await grade(page, "4");
  await grade(page, "4");
  await grade(page, "1"); // Again: comes back at the end of this pass
  await expect(page.getByTestId("counters")).toHaveText("New 3/10 · Reviews 0/60");
  await expect(page.getByTestId("sync-chip")).toHaveText("3 reviews waiting to sync");
  await expect(page.getByText(/^4 \/ 11 · new$/)).toBeVisible(); // 10 cards + the Again card re-queued
  await page.screenshot({ path: `${SHOTS}/007-offline-chip-390.png` });

  // a reload while offline still works and keeps the same position
  await page.reload();
  await expect(page.getByTestId("review-card")).toBeVisible();
  await expect(page.getByTestId("offline-banner")).toBeVisible();
  await expect(page.getByTestId("counters")).toHaveText("New 3/10 · Reviews 0/60");
  await expect(page.getByTestId("sync-chip")).toHaveText("3 reviews waiting to sync");
  await expect(page.getByText(/^4 \/ 11 · new$/)).toBeVisible();

  await context.setOffline(false);
  await expect(page.getByTestId("sync-chip")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId("offline-banner")).toHaveCount(0);

  // the server now has all three, once each
  const today = await (await page.request.get("/api/review/today")).json();
  expect(today.counters).toMatchObject({ newDone: 3, newLimit: 10 });
  // 7 new cards left under the limit (+ the Again card once its one-minute step is due)
  expect([7, 8]).toContain(today.items.length)
  const db = new Database(DB, { readonly: true });
  expect(db.prepare("select count(*) from review_log").pluck().get()).toBe(3);
  expect(db.prepare("select count(distinct client_review_id) from review_log").pluck().get()).toBe(3);
  db.close();
});

test("a card graded Again comes back at the end of the current pass (online)", async ({ page }) => {
  await page.goto("/review");
  await expect(page.getByTestId("review-card")).toBeVisible();
  const total = async () => Number((await page.getByText(/^\d+ \/ \d+ · (new|review)$/).innerText()).match(/\/ (\d+)/)?.[1]);
  const before = await total();
  const front = await page.getByTestId("front").innerText();
  await grade(page, "1");
  expect(await total()).toBe(before + 1);
  // walk to the end of the queue: the same card is the last one
  for (let i = 0; i < before - 1; i++) await grade(page, "4");
  await expect(page.getByTestId("front")).toHaveText(front);
  await page.screenshot({ path: `${SHOTS}/007-again-requeued-390.png` });
});

test("exports download as CSV and as an Anki package", async ({ page }) => {
  await page.goto("/books/sea-and-sky");
  await expect(page.getByRole("link", { name: "CSV" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Anki (.apkg)" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/007-export-390.png` });

  const csv = await page.request.get("/books/sea-and-sky/export.csv");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-disposition"]).toContain("sea-and-sky.csv");
  const text = await csv.text();
  expect(text.startsWith("﻿front,back,tags,source_page,quote\r\n")).toBe(true);
  expect(text.trimEnd().split("\r\n")).toHaveLength(13); // header + 12 cards

  const apkg = await page.request.get("/books/sea-and-sky/export.apkg");
  expect(apkg.status()).toBe(200);
  expect((await apkg.body()).subarray(0, 2).toString()).toBe("PK");
  expect((await page.request.get("/books/nope/export.csv")).status()).toBe(404);
});
