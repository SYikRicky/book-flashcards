"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

/** "In review" switch for one chapter: off keeps its new cards out of the daily queue (D46). */
export function ReviewSwitch({
  slug,
  chapter,
  inReview,
  setInReview,
}: {
  slug: string;
  chapter: number;
  inReview: boolean;
  setInReview: (slug: string, chapter: number, enabled: boolean) => Promise<void>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [on, setOn] = useState(inReview);

  function toggle() {
    const next = !on;
    setOn(next);
    startTransition(async () => {
      try {
        await setInReview(slug, chapter, next);
      } catch {
        setOn(!next); // the server refused: show the real state again
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`Chapter ${chapter} in review`}
      disabled={pending}
      onClick={toggle}
      className="inline-flex min-h-11 items-center gap-3 rounded-lg pr-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
    >
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
      <span>{on ? "In review" : "Not in review"}</span>
    </button>
  );
}
