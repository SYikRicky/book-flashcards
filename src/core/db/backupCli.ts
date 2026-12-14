import { fromProjectRoot } from "../paths";
import { backupDb, pruneBackups } from "./backup";
import { openDb } from "./open";

const KEEP = 14;

async function main(): Promise<void> {
  const db = openDb();
  try {
    const dir = fromProjectRoot("data", "backups");
    const file = await backupDb(db, dir, new Date());
    pruneBackups(dir, KEEP);
    console.log(`backup written: ${file} (keeping the last ${KEEP})`);
  } finally {
    db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
