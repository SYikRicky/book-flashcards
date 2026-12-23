"use server";

import { revalidatePath } from "next/cache";
import { type CardLanguage, setBookCardLanguage } from "../src/books";
import { deleteCard } from "../src/cards";
import { ReviewRefusedError, setChapterInReview, submitReview, type SubmitResult } from "../src/review";
import { Rating } from "../src/scheduling";
import { syncBookConcepts, syncChapterConcepts } from "../src/concepts";
import { getRuntime, importExtracted, startGeneration } from "../src/library";

export async function importBookAction(formData: FormData): Promise<void> {
  const { db, extractedRoot } = getRuntime();
  const slug = formData.get("slug");
  if (typeof slug !== "string") throw new Error("Missing book slug");
  await importExtracted(db, extractedRoot, slug);
  revalidatePath("/");
}

export async function startGenerationAction(slug: string, chapter: number): Promise<void> {
  const { db, jobs, generator, figureGenerator, sink } = getRuntime();
  await startGeneration({ db, jobs, generator, figureGenerator, sink }, slug, chapter);
  revalidatePath(`/books/${slug}`);
}

export async function setChapterInReviewAction(slug: string, chapter: number, enabled: boolean): Promise<void> {
  if (!Number.isInteger(chapter)) throw new Error(`Unknown chapter ${chapter}`);
  setChapterInReview(getRuntime().db, slug, chapter, enabled);
  revalidatePath(`/books/${slug}`);
  revalidatePath("/");
}

export async function setCardLanguageAction(slug: string, language: CardLanguage): Promise<void> {
  if (language !== "en" && language !== "zh-HK") throw new Error(`Unsupported card language ${language}`);
  setBookCardLanguage(getRuntime().db, slug, language);
  revalidatePath(`/books/${slug}`);
}

export async function deleteCardAction(id: string, slug: string, chapter: number): Promise<void> {
  deleteCard(getRuntime().db, id);
  revalidatePath(`/books/${slug}/chapters/${chapter}`);
  revalidatePath(`/books/${slug}`);
  revalidatePath("/");
}

/** Stores one review. A repeated `clientReviewId` is a no-op, so the offline client can replay safely. */
export async function submitReviewAction(cardId: string, rating: number, clientReviewId: string, reviewedAt: string): Promise<SubmitResult> {
  if (!Object.values(Rating).includes(rating as Rating)) return { ok: false, error: `Invalid grade ${rating}` };
  const reviewed = new Date(reviewedAt);
  if (!clientReviewId || clientReviewId.length > 64 || Number.isNaN(reviewed.getTime())) return { ok: false, error: "Invalid review" };
  const now = new Date(Math.min(reviewed.getTime(), Date.now()));
  try {
    submitReview(getRuntime().db, cardId, rating as Rating, now, clientReviewId);
  } catch (error) {
    if (error instanceof ReviewRefusedError) return { ok: false, error: error.message };
    throw error; // anything else (e.g. a busy database) is transient: the client keeps the grade and retries
  }
  revalidatePath("/");
  return { ok: true };
}

/** Sends one book's concept summaries to the mirror (a no-op when Hindsight is off). */
export async function syncBookConceptsAction(slug: string): Promise<{ sent: number; failed: number }> {
  const { db, sink } = getRuntime();
  const result = await syncBookConcepts(db, sink, slug);
  revalidatePath(`/books/${slug}`);
  return result;
}

/** Sends one chapter's concept summary, e.g. when the owner leaves the scan screen. */
export async function syncChapterConceptsAction(slug: string, chapter: number): Promise<void> {
  const { db, sink } = getRuntime();
  await syncChapterConcepts(db, sink, slug, chapter);
}
