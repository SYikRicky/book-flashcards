/** The study day (`YYYY-MM-DD`) an instant belongs to: local calendar day in `timeZone`, shifted by the rollover hour. */
export function studyDay(instant: Date, timeZone: string, rolloverHour: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const localAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return new Date(localAsUtc - rolloverHour * 3_600_000).toISOString().slice(0, 10);
}

const previousDay = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Consecutive study days with a review, ending today, or yesterday if today has none yet. */
export function streakFrom(reviewDays: ReadonlySet<string>, today: string): number {
  let cursor = reviewDays.has(today) ? today : previousDay(today);
  let streak = 0;
  while (reviewDays.has(cursor)) {
    streak++;
    cursor = previousDay(cursor);
  }
  return streak;
}

/** One new card after every three reviews; leftover new cards go at the end. */
export function interleave<T>(reviews: T[], fresh: T[]): T[] {
  const queue: T[] = [];
  const pending = [...fresh];
  reviews.forEach((review, index) => {
    queue.push(review);
    const next = (index + 1) % 3 === 0 ? pending.shift() : undefined;
    if (next !== undefined) queue.push(next);
  });
  return [...queue, ...pending];
}
