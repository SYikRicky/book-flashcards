import { describe, expect, it } from "vitest";
import { interleave, streakFrom, studyDay } from "../../../src/review";

describe("studyDay", () => {
  const HK = "Asia/Hong_Kong";
  it("03:59 HKT still belongs to the previous study day, 04:01 starts the new one", () => {
    expect(studyDay(new Date("2026-12-13T19:59:00Z"), HK, 4)).toBe("2026-12-13"); // 03:59 HKT on the 14th
    expect(studyDay(new Date("2026-12-13T20:01:00Z"), HK, 4)).toBe("2026-12-14"); // 04:01 HKT on the 14th
  });
  it("uses the timezone's calendar, not UTC", () => {
    expect(studyDay(new Date("2026-12-14T17:00:00Z"), HK, 0)).toBe("2026-12-15");
  });
  it("handles a rollover hour of zero at midnight local time", () => {
    expect(studyDay(new Date("2026-12-13T16:00:00Z"), HK, 0)).toBe("2026-12-14");
  });
});

describe("interleave", () => {
  it("puts one new card after every three reviews, then appends the rest", () => {
    expect(interleave(["r1", "r2", "r3", "r4", "r5", "r6", "r7"], ["n1", "n2", "n3"])).toEqual([
      "r1", "r2", "r3", "n1", "r4", "r5", "r6", "n2", "r7", "n3",
    ]);
  });
  it("returns only new cards when nothing is due", () => {
    expect(interleave([], ["n1", "n2"])).toEqual(["n1", "n2"]);
  });
});

describe("streakFrom", () => {
  it("counts consecutive days ending today", () => {
    expect(streakFrom(new Set(["2026-12-12", "2026-12-13", "2026-12-14"]), "2026-12-14")).toBe(3);
  });
  it("keeps yesterday's streak when today has no review yet", () => {
    expect(streakFrom(new Set(["2026-12-12", "2026-12-13"]), "2026-12-14")).toBe(2);
  });
  it("a gap day breaks the streak", () => {
    expect(streakFrom(new Set(["2026-12-10", "2026-12-11", "2026-12-13", "2026-12-14"]), "2026-12-14")).toBe(2);
  });
  it("is zero when the last review was before yesterday", () => {
    expect(streakFrom(new Set(["2026-12-11"]), "2026-12-14")).toBe(0);
  });
  it("crosses month and year boundaries", () => {
    expect(streakFrom(new Set(["2026-12-31", "2027-01-01"]), "2027-01-01")).toBe(2);
  });
});
