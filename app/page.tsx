import Link from "next/link";
import { panel, secondaryButton } from "../src/core/components/styles";
import { getLibrary, getRuntime, listImportable } from "../src/library";
import { importBookAction } from "./actions";

export const dynamic = "force-dynamic";

export default function LibraryPage() {
  const { db, extractedRoot } = getRuntime();
  const books = getLibrary(db);
  const importable = listImportable(db, extractedRoot);

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="mb-3 text-xl font-semibold">Library</h1>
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
