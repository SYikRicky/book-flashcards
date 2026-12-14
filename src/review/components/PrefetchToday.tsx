"use client";

import { useEffect } from "react";
import type { ReviewPayload } from "../types";

/** While online, fetches today's queue and its figures so the service worker has them for offline review. */
export function PrefetchToday() {
  useEffect(() => {
    if (!navigator.onLine) return;
    void fetch("/api/review/today", { cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<ReviewPayload>) : undefined))
      .then((payload) => {
        for (const item of payload?.items ?? []) if (item.figure) void fetch(item.figure.url).catch(() => undefined);
      })
      .catch(() => undefined);
  }, []);
  return null;
}
