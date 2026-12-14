import { describe, expect, it } from "vitest";
import { gradeCard, newCardState, Rating, stateFromJson, stateToJson } from "../../../src/scheduling";

describe("card state JSON", () => {
  it("round-trips a state through JSON text, dates included", () => {
    const now = new Date("2026-12-14T02:00:00Z");
    const state = gradeCard(newCardState(now), Rating.Good, now);
    expect(stateFromJson(JSON.parse(JSON.stringify(stateToJson(state))))).toEqual(state);
  });
  it("keeps a null last review", () => {
    const state = newCardState(new Date("2026-12-14T02:00:00Z"));
    expect(stateFromJson(stateToJson(state)).lastReview).toBeNull();
  });
});
