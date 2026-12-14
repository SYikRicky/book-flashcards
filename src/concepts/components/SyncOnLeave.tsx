"use client";

import { useEffect, useRef } from "react";

/** Sends the chapter's concept summary when the owner leaves the scan screen (unchanged chapters are skipped server-side). */
export function SyncOnLeave({ sync }: { sync: () => Promise<void> }) {
  const latest = useRef(sync);
  useEffect(() => {
    latest.current = sync;
  });
  useEffect(
    () => () => {
      void latest.current().catch(() => undefined);
    },
    [],
  );
  return null;
}
