"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { primaryButton } from "../../core/components/styles";
import type { JobState } from "../jobs";

type Status = JobState | { status: "idle" };

export function GenerateButton({
  slug,
  chapter,
  generated,
  start,
}: {
  slug: string;
  chapter: number;
  generated: boolean;
  start: (slug: string, chapter: number) => Promise<void>;
}) {
  const router = useRouter();
  const [job, setJob] = useState<Status>({ status: "idle" });
  const [error, setError] = useState<string | null>(null);

  const poll = useCallback(
    () =>
      fetch(`/api/jobs/${slug}/${chapter}`, { cache: "no-store" })
        .then((response) => response.json() as Promise<Status>)
        .then(setJob),
    [slug, chapter],
  );

  const running = job.status === "running";
  useEffect(() => {
    // Poll once on mount (a job may already be running after a reload), then every second while it runs.
    void poll();
    if (!running) return;
    const timer = setInterval(() => void poll(), 1000);
    return () => clearInterval(timer);
  }, [running, poll]);

  const finished = job.status === "done";
  useEffect(() => {
    if (finished) router.refresh();
  }, [finished, router]);

  async function onClick() {
    setError(null);
    try {
      await start(slug, chapter);
      await poll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start generation");
    }
  }

  if (job.status === "running") {
    return (
      <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">
        Generating… window {Math.max(job.window, 0)} / {job.windows || "?"} · {job.inserted} cards
      </p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={onClick} className={primaryButton}>
        {generated ? "Generate more" : "I finished this → Generate"}
      </button>
      {generated && <p className="text-xs text-zinc-500">May add near-duplicates; delete them on the scan screen.</p>}
      {job.status === "failed" && <p className="text-sm text-red-600 dark:text-red-400">Generation stopped: {job.error}</p>}
      {job.status === "done" && !!job.figuresFailed && (
        <p className="text-sm text-red-600 dark:text-red-400">Could not make cards for {job.figuresFailed} figure(s). Retry them with: pnpm generate-figures {slug} {chapter}</p>
      )}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
