import { type DBSchema, openDB } from "idb";
import { enqueueReview, type PendingReview } from "../syncQueue";

interface Schema extends DBSchema {
  kv: { key: string; value: PendingReview[] };
}

const KEY = "pending";
const database = () => openDB<Schema>("flashcards-offline", 1, { upgrade: (db) => db.createObjectStore("kv") });

/** Reviews graded on this device that the server has not confirmed yet, oldest first. */
export async function listPending(): Promise<PendingReview[]> {
  return (await (await database()).get("kv", KEY)) ?? [];
}

/** Adds a review to the stored queue (a repeated `clientReviewId` is ignored). */
export async function addPending(review: PendingReview): Promise<void> {
  const tx = (await database()).transaction("kv", "readwrite");
  const current = (await tx.store.get(KEY)) ?? [];
  await tx.store.put(enqueueReview(current, review), KEY);
  await tx.done;
}

/** Removes confirmed reviews from the stored queue; reviews added meanwhile stay. */
export async function removePending(clientReviewIds: string[]): Promise<void> {
  const gone = new Set(clientReviewIds);
  const tx = (await database()).transaction("kv", "readwrite");
  const current = (await tx.store.get(KEY)) ?? [];
  await tx.store.put(
    current.filter((review) => !gone.has(review.clientReviewId)),
    KEY,
  );
  await tx.done;
}
