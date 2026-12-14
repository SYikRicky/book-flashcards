import type Database from "better-sqlite3";

export interface ReviewSettings {
  newPerDay: number;
  reviewsPerDay: number;
  rolloverHour: number;
  timezone: string;
}

export function getSettings(db: Database.Database): ReviewSettings {
  const rows = db.prepare("select key, value from settings").all() as { key: string; value: string }[];
  const values = new Map(rows.map((row) => [row.key, row.value]));
  return {
    newPerDay: Number(values.get("new_per_day")),
    reviewsPerDay: Number(values.get("reviews_per_day")),
    rolloverHour: Number(values.get("day_rollover_hour")),
    timezone: values.get("timezone") ?? "UTC",
  };
}
