/** Sets the language a book's cards are generated in (D47). Run: pnpm set-card-language <slug> <en|zh-HK> */
import { type CardLanguage, setBookCardLanguage } from "../src/books";
import { openDb } from "../src/core/db";

const [slug, language] = process.argv.slice(2);
if (!slug || (language !== "en" && language !== "zh-HK")) {
  console.error("usage: pnpm set-card-language <slug> <en|zh-HK>");
  process.exit(1);
}
const db = openDb();
setBookCardLanguage(db, slug, language as CardLanguage);
console.log(`${slug}: future cards in ${language}`);
db.close();
