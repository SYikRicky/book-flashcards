import type { GenerationProgress, GenerationResult } from "./generateChapter";

/** Key of the generation job for one chapter. */
export const jobKey = (bookId: string, chapter: number): string => `${bookId}/${chapter}`;

export interface JobState {
  status: "running" | "done" | "failed";
  window: number;
  windows: number;
  inserted: number;
  /** Figures whose cards could not be made; the next run tries them again. */
  figuresFailed?: number;
  error?: string;
}

/** In-memory job table (D32): one job per key; starting a running key returns the same job. */
export class JobTable {
  private readonly jobs = new Map<string, JobState>();
  private readonly pending = new Map<string, Promise<void>>();

  get(key: string): JobState | undefined {
    return this.jobs.get(key);
  }

  start(key: string, run: (onProgress: (progress: GenerationProgress) => void) => Promise<GenerationResult>): JobState {
    const existing = this.jobs.get(key);
    if (existing?.status === "running") return existing;

    const job: JobState = { status: "running", window: 0, windows: 0, inserted: 0 };
    this.jobs.set(key, job);
    this.pending.set(
      key,
      run((progress) => Object.assign(job, progress)).then(
        (result) => void Object.assign(job, { status: "done", inserted: result.inserted + (result.figures?.inserted ?? 0), figuresFailed: (result.figures?.failed.length ?? 0) + new Set(result.figures?.rejected.map((card) => card.figurePath)).size }),
        (error: unknown) => void Object.assign(job, { status: "failed", error: error instanceof Error ? error.message : String(error) }),
      ),
    );
    return job;
  }

  /** Resolves when the key's latest job has finished (for tests and graceful shutdown). */
  async settled(key: string): Promise<void> {
    await this.pending.get(key);
  }
}
