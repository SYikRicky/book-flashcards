import Link from "next/link";
import { ProgressBar } from "../src/core/components/ProgressBar";
import { panel, primaryButton, secondaryButton } from "../src/core/components/styles";
import { getLibrary, getRuntime, listImportable } from "../src/library";
import { PrefetchToday } from "../src/review/components/PrefetchToday";
import { getBookProgress, getStreakDays, getTodayCounters, getTodayQueue } from "../src/review";
import { importBookAction } from "./actions";

export const dynamic = "force-dynamic";

export default function LibraryPage() {
  const { db, extractedRoot } = getRuntime();
  const books = getLibrary(db);
  const importable = listImportable(db, extractedRoot);
  const now = new Date();
  const due = getTodayQueue(db, now).length;
  const counters = getTodayCounters(db, now);
  const streak = getStreakDays(db, now);
  const progress = new Map(getBookProgress(db).map((p) => [p.bookId, p]));

  return (
    <div className="flex flex-col gap-8">
      {books.length > 0 && (
        <section className={`${panel} flex flex-col gap-3`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold">Review ({due} due)</h1>
              <p data-testid="home-counters" className="text-sm text-zinc-600 dark:text-zinc-400">
                New {counters.newDone}/{counters.newLimit} · Reviews {counters.reviewsDone}/{counters.reviewsLimit}
              </p>
            </div>
            <p data-testid="streak" className="whitespace-nowrap text-sm font-medium">
              Streak: {streak} {streak === 1 ? "day" : "days"}
            </p>
          </div>
          {due > 0 ? (
            <>
              <Link href="/review" className={primaryButton}>
                Start review
              </Link>
              <PrefetchToday />
            </>
          ) : (
            <p className="inline-flex min-h-11 items-center justify-center rounded-lg bg-zinc-100 px-4 text-sm text-zinc-500 dark:bg-zinc-800">
              All caught up
            </p>
          )}
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold">Library</h2>
        {books.length === 0 ? (
          <p className="text-zinc-600 dark:text-zinc-400">No books yet. Import an extracted book below.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {books.map((book) => (
              <li key={book.id}>
                <Link href={`/books/${book.id}`} className={`${panel} block min-h-11 hover:border-zinc-400`}>
                  <span className="block font-medium">{book.title}</span>
                  <span className="text-sm text-zinc-600 dark:text-zinc-400">
                    {book.chapterCount} chapters · {book.cardCount} cards
                  </span>
                  {book.cardCount > 0 && (
                    <span className="mt-3 block">
                      <ProgressBar value={progress.get(book.id)?.cardsSeen ?? 0} max={book.cardCount} label={`${book.title} cards reviewed`} />
                      <span data-testid="book-progress" className="mt-1 block text-xs text-zinc-500">
                        {progress.get(book.id)?.cardsSeen ?? 0} of {book.cardCount} reviewed · {progress.get(book.id)?.cardsMature ?? 0} mature
                      </span>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Import</h2>
        {importable.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Nothing to import. Extract a PDF first:
            <code className="mt-2 block overflow-x-auto rounded-lg bg-zinc-100 p-3 text-xs dark:bg-zinc-900">
              uv run python -m extract &lt;pdf&gt; --out data/extracted/&lt;slug&gt;/
            </code>
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {importable.map((slug) => (
              <li key={slug} className={`${panel} flex items-center justify-between gap-3`}>
                <span className="min-w-0 truncate font-mono text-sm">{slug}</span>
                <form action={importBookAction}>
                  <input type="hidden" name="slug" value={slug} />
                  <button type="submit" className={secondaryButton}>
                    Import
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
