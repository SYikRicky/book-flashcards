import { describe, expect, it } from "vitest";
import { type GenerationResult, JobTable } from "../../../src/generation";

const result: GenerationResult = { inserted: 2, rejected: [], skippedDuplicates: 0, skippedOverCap: 0, gapFilled: 0, gapSections: [] };
const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
};

describe("JobTable", () => {
  it("returns undefined for an unknown key", () => {
    expect(new JobTable().get("a")).toBeUndefined();
  });

  it("tracks progress and completion", async () => {
    const jobs = new JobTable();
    const gate = deferred<GenerationResult>();
    jobs.start("a", async (onProgress) => {
      onProgress({ window: 1, windows: 2, inserted: 1 });
      return gate.promise;
    });
    await Promise.resolve();
    expect(jobs.get("a")).toMatchObject({ status: "running", window: 1, windows: 2, inserted: 1 });
    gate.resolve(result);
    await jobs.settled("a");
    expect(jobs.get("a")).toMatchObject({ status: "done", inserted: 2 });
  });

  it("returns the same running job on a second start, without running twice", () => {
    const jobs = new JobTable();
    const gate = deferred<GenerationResult>();
    let runs = 0;
    const run = () => (runs++, gate.promise);
    const first = jobs.start("a", run);
    const second = jobs.start("a", run);
    expect(second).toBe(first);
    expect(runs).toBe(1);
  });

  it("records a failure with its message", async () => {
    const jobs = new JobTable();
    jobs.start("a", async () => {
      throw new Error("claude exited with 1");
    });
    await jobs.settled("a");
    expect(jobs.get("a")).toMatchObject({ status: "failed", error: "claude exited with 1" });
  });

  it("counts figure cards and reports how many figures failed", async () => {
    const jobs = new JobTable();
    const failed = [{ figurePath: "figures/figure-1.png", error: "timed out" }];
    jobs.start("a", async () => ({ ...result, figures: { eligible: 4, calls: 4, inserted: 3, empty: 0, skippedDuplicates: 0, rejected: [], failed } }));
    await jobs.settled("a");
    expect(jobs.get("a")).toMatchObject({ status: "done", inserted: 5, figuresFailed: 1 });
  });

  it("lets a finished job be started again", async () => {
    const jobs = new JobTable();
    jobs.start("a", async () => result);
    await jobs.settled("a");
    jobs.start("a", async () => ({ ...result, inserted: 5 }));
    await jobs.settled("a");
    expect(jobs.get("a")).toMatchObject({ status: "done", inserted: 5 });
  });
});
