/** Keeps chapters out of the daily review (D46). Run: pnpm exec tsx scripts/disable-chapters.ts <slug> <chapterNo...> [--enable] */
import { openDb } from "../src/core/db";
import { setChapterInReview } from "../src/review";

const [slug, ...rest] = process.argv.slice(2);
const enable = rest.includes("--enable");
const chapters = rest.filter((arg) => arg !== "--enable").map(Number);
if (!slug || chapters.length === 0 || chapters.some((n) => !Number.isInteger(n))) {
  console.error("usage: tsx scripts/disable-chapters.ts <slug> <chapterNo...> [--enable]");
  process.exit(1);
}
const db = openDb();
for (const chapter of chapters) setChapterInReview(db, slug, chapter, enable);
console.log(`${slug}: chapters ${chapters.join(", ")} ${enable ? "in" : "out of"} review`);
db.close();
