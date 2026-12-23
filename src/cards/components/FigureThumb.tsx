/** A figure from the book at a readable size (scan and review screens); its caption is left out when the card quotes it just below. */
export function FigureThumb({ src, caption, quote }: { src: string; caption?: string | undefined; quote: string }) {
  return (
    <figure className="mt-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- local file served by our own route */}
      <img
        src={src}
        alt={caption ?? "Figure from the source page"}
        loading="lazy"
        className="block max-h-64 min-h-24 w-full rounded-lg border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-700"
      />
      {caption && caption !== quote && <figcaption className="mt-1 text-xs text-zinc-500">{caption}</figcaption>}
    </figure>
  );
}
