import { openDb } from "../core/db";
import { importBook } from "./import";

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error("usage: pnpm import-book <extractedDir>");
  process.exit(1);
}
const { bookId, chapters } = importBook(openDb(), dir);
console.log(`imported ${bookId}: ${chapters} chapters`);
