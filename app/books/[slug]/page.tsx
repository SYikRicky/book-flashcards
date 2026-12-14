import Link from "next/link";
import { notFound } from "next/navigation";
import { getBookCardLanguage, listBooks } from "../../../src/books";
import { CardLanguageSelect } from "../../../src/books/components/CardLanguageSelect";
import { GenerateButton } from "../../../src/generation/components/GenerateButton";
import { panel } from "../../../src/core/components/styles";
import { SyncConceptsButton } from "../../../src/concepts/components/SyncConceptsButton";
import { countUnsyncedConcepts } from "../../../src/concepts";
import { getRuntime, listChapterOverview } from "../../../src/library";
import { ReviewSwitch } from "../../../src/review/components/ReviewSwitch";
import { setCardLanguageAction, setChapterInReviewAction, startGenerationAction, syncBookConceptsAction } from "../../actions";

export const dynamic = "force-dynamic";

const STATUS_LABEL = { not_read: "not read", read: "not read", generated: "generated" } as const;

export default async function ChaptersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { db, sink } = getRuntime();
  const book = listBooks(db).find((b) => b.id === slug);
  if (!book) notFound();
  const chapters = listChapterOverview(db, slug);

  return (
    <div>
      <p className="-mt-3 mb-1 text-sm">
        <Link href="/" className="inline-flex min-h-11 items-center underline">
          ← Library
        </Link>
      </p>
      <h1 className="mb-2 text-xl font-semibold">{book.title}</h1>
      <p className="mb-4 flex flex-wrap items-center gap-x-4 text-sm">
        <span className="text-zinc-600 dark:text-zinc-400">Export deck:</span>
        <a href={`/books/${slug}/export.csv`} download className="inline-flex min-h-11 items-center underline">
          CSV
        </a>
        <a href={`/books/${slug}/export.apkg`} download className="inline-flex min-h-11 items-center underline">
          Anki (.apkg)
        </a>
      </p>
      <CardLanguageSelect slug={slug} language={getBookCardLanguage(db, slug)} setLanguage={setCardLanguageAction} />
      {sink.enabled && (
        <div className="mb-4">
          <SyncConceptsButton slug={slug} unsynced={countUnsyncedConcepts(db, slug)} sync={syncBookConceptsAction} />
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {chapters.map((chapter) => (
          <li key={chapter.number} data-testid="chapter" className={`${panel} flex flex-col gap-3`}>
            <div>
              <p className="font-medium">
                {chapter.number}. {chapter.title}
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                <span data-testid="status">{STATUS_LABEL[chapter.status]}</span> · {chapter.cardCount} cards
              </p>
            </div>
            <ReviewSwitch slug={slug} chapter={chapter.number} inReview={chapter.inReview} setInReview={setChapterInReviewAction} />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <GenerateButton slug={slug} chapter={chapter.number} generated={chapter.status === "generated"} start={startGenerationAction} />
              {chapter.cardCount > 0 && (
                <Link href={`/books/${slug}/chapters/${chapter.number}`} className="inline-flex min-h-11 items-center underline">
                  Scan cards →
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
