"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { CardLanguage } from "../types";

const LABELS: Record<CardLanguage, string> = { en: "English", "zh-HK": "繁體中文 (廣東話)" };

/** Picks the language of a book's future cards (D47); cards already made are not changed. */
export function CardLanguageSelect({
  slug,
  language,
  setLanguage,
}: {
  slug: string;
  language: CardLanguage;
  setLanguage: (slug: string, language: CardLanguage) => Promise<void>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(language);
  const [pending, startTransition] = useTransition();

  function onChange(next: CardLanguage) {
    const previous = value;
    setValue(next);
    startTransition(async () => {
      try {
        await setLanguage(slug, next);
      } catch {
        setValue(previous);
      }
      router.refresh();
    });
  }

  return (
    <div className="mb-4 flex flex-col gap-1">
      <label className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-zinc-600 dark:text-zinc-400">Card language:</span>
        <select
          value={value}
          disabled={pending}
          onChange={(event) => onChange(event.target.value as CardLanguage)}
          className="min-h-11 rounded-lg border border-zinc-300 bg-white px-3 dark:border-zinc-700 dark:bg-zinc-900"
        >
          {Object.entries(LABELS).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-zinc-500">Applies to cards generated from now on; existing cards stay as they are.</p>
    </div>
  );
}
