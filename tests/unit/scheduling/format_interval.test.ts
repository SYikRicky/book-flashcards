import { describe, expect, it } from "vitest";
import { formatInterval } from "../../../src/scheduling";

const NOW = new Date("2026-12-14T00:00:00Z");
const after = (ms: number) => new Date(NOW.getTime() + ms);

describe("formatInterval", () => {
  it.each([
    [30_000, "<1m"],
    [60_000, "1m"],
    [10 * 60_000, "10m"],
    [3 * 3_600_000, "3h"],
    [86_400_000, "1d"],
    [9 * 86_400_000, "9d"],
    [45 * 86_400_000, "1.5mo"],
    [400 * 86_400_000, "1.1y"],
  ])("%d ms -> %s", (ms, label) => {
    expect(formatInterval(NOW, after(ms))).toBe(label);
  });
});
