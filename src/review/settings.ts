import type Database from "better-sqlite3";

export interface ReviewSettings {
  newPerDay: number;
  reviewsPerDay: number;
  rolloverHour: number;
  timezone: string;
}

const DEFAULTS: ReviewSettings = { newPerDay: 10, reviewsPerDay: 60, rolloverHour: 4, timezone: "Asia/Hong_Kong" };

const isTimeZone = (name: string): boolean => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
};

/** Reads the `settings` table; a missing or invalid value falls back to its default. */
export function getSettings(db: Database.Database): ReviewSettings {
  const rows = db.prepare("select key, value from settings").all() as { key: string; value: string }[];
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const count = (key: string, fallback: number): number => {
    const value = Number(values.get(key));
    return values.has(key) && Number.isInteger(value) && value >= 0 ? value : fallback;
  };
  const timezone = values.get("timezone") ?? "";
  return {
    newPerDay: count("new_per_day", DEFAULTS.newPerDay),
    reviewsPerDay: count("reviews_per_day", DEFAULTS.reviewsPerDay),
    rolloverHour: Math.min(count("day_rollover_hour", DEFAULTS.rolloverHour), 23),
    timezone: isTimeZone(timezone) ? timezone : DEFAULTS.timezone,
  };
}
