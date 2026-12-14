/** One chapter's concept summary, sent to the mirror. The id is stable, so a re-send replaces. */
export interface ConceptEntry {
  /** `book:<slug>/chapter:<n>`. */
  id: string;
  title: string;
  text: string;
}

/** Where concept entries go. Write-only (D14): nothing is ever read back. */
export interface ConceptSink {
  /** False for the no-op sink: nothing is queued or recorded. */
  readonly enabled: boolean;
  /** Stores or replaces the entry; rejects on any failure. */
  retain(entry: ConceptEntry): Promise<void>;
}
