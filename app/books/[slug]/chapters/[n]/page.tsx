import Link from "next/link";
import { notFound } from "next/navigation";
import { getChapter } from "../../../../../src/books";
import { figureCaption, figureUrl, listCards } from "../../../../../src/cards";
import { CardScanList, type ScanCard } from "../../../../../src/cards/components/CardScanList";
import { getRuntime } from "../../../../../src/library";
import { deleteCardAction } from "../../../../actions";

export const dynamic = "force-dynamic";

export default async function ScanPage({ params }: { params: Promise<{ slug: string; n: string }> }) {
  const { slug, n } = await params;
  const number = Number(n);
  const { db } = getRuntime();
  const chapter = Number.isInteger(number) ? await getChapter(db, slug, number) : null;
  if (!chapter) notFound();

  const cards: ScanCard[] = listCards(db, { bookId: slug, chapter: number }).map((card) => ({
    id: card.id,
    type: card.type,
    front: card.front,
    back: card.back,
    quote: card.quote,
    sourcePage: card.source_page,
    ...(card.figure_path
      ? { figureUrl: figureUrl(slug, card.figure_path), figureCaption: figureCaption(chapter, card.figure_path) }
      : {}),
  }));

  async function remove(id: string) {
    "use server";
    await deleteCardAction(id, slug, number);
  }

  return (
    <div>
      <p className="-mt-3 mb-1 text-sm">
        <Link href={`/books/${slug}`} className="inline-flex min-h-11 items-center underline">
          ← Chapters
        </Link>
      </p>
      <h1 className="mb-1 text-xl font-semibold">
        {number}. {chapter.title}
      </h1>
      <CardScanList cards={cards} remove={remove} />
    </div>
  );
}
