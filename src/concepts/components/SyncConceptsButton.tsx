"use client";

import { useState, useTransition } from "react";
import { secondaryButton } from "../../core/components/styles";

/** Sends a book's concept summaries to the mirror and shows how many are still waiting. */
export function SyncConceptsButton({
  slug,
  unsynced,
  sync,
}: {
  slug: string;
  unsynced: number;
  sync: (slug: string) => Promise<{ sent: number; failed: number }>;
}) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <span data-testid="concept-status" className="text-zinc-600 dark:text-zinc-400">
        Concept mirror: {unsynced === 0 ? "up to date" : `${unsynced} waiting or failed`}
      </span>
      <button
        type="button"
        disabled={pending}
        className={secondaryButton}
        onClick={() =>
          startTransition(async () => {
            const result = await sync(slug);
            setMessage(result.failed > 0 ? `${result.failed} failed, will retry` : `${result.sent} sent`);
          })
        }
      >
        {pending ? "Syncing…" : "Sync concepts"}
      </button>
      {message && <span className="text-zinc-500">{message}</span>}
    </div>
  );
}
