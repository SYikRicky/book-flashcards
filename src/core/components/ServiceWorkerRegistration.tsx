"use client";

import { useEffect } from "react";

/** Registers `/sw.js` so the app can be installed and reviewed offline (needs https or localhost). */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
  }, []);
  return null;
}
