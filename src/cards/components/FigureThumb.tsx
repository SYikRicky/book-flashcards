/** A figure from the book, shown at a readable size with its caption (scan and review screens). */
export function FigureThumb({ src, caption }: { src: string; caption?: string | undefined }) {
  return (
    <figure className="mt-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- local file served by our own route */}
      <img
        src={src}
        alt={caption ?? "Figure from the source page"}
        loading="lazy"
        className="block max-h-64 min-h-24 w-full rounded-lg border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-700"
      />
      {caption && <figcaption className="mt-1 text-xs text-zinc-500">{caption}</figcaption>}
    </figure>
  );
}
