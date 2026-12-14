"use server";

import { revalidatePath } from "next/cache";
import { deleteCard } from "../src/cards";
import { submitReview } from "../src/review";
import { Rating } from "../src/scheduling";
import { getRuntime, importExtracted, startGeneration } from "../src/library";

export async function importBookAction(formData: FormData): Promise<void> {
  const { db, extractedRoot } = getRuntime();
  const slug = formData.get("slug");
  if (typeof slug !== "string") throw new Error("Missing book slug");
  await importExtracted(db, extractedRoot, slug);
  revalidatePath("/");
}

export async function startGenerationAction(slug: string, chapter: number): Promise<void> {
  const { db, jobs, generator } = getRuntime();
  await startGeneration({ db, jobs, generator }, slug, chapter);
  revalidatePath(`/books/${slug}`);
}

export async function deleteCardAction(id: string, slug: string, chapter: number): Promise<void> {
  deleteCard(getRuntime().db, id);
  revalidatePath(`/books/${slug}/chapters/${chapter}`);
  revalidatePath(`/books/${slug}`);
  revalidatePath("/");
}

export async function submitReviewAction(cardId: string, rating: number): Promise<void> {
  if (!Object.values(Rating).includes(rating as Rating)) throw new Error(`Invalid grade ${rating}`);
  submitReview(getRuntime().db, cardId, rating as Rating, new Date());
  revalidatePath("/");
}
