import type { ConceptEntry, ConceptSink } from "./types";

/** Used when Hindsight is not configured (the default): the app runs fully without it. */
export class NoopSink implements ConceptSink {
  readonly enabled = false;
  async retain(_entry: ConceptEntry): Promise<void> {}
}
