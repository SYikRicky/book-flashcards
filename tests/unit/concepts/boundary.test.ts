import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : /\.(ts|tsx)$/.test(entry.name) ? [join(dir, entry.name)] : [],
  );
}

describe("Hindsight stays out of scheduling (D14)", () => {
  for (const feature of ["scheduling", "review"]) {
    it(`nothing under src/${feature}/ imports src/concepts/`, () => {
      const offenders = sourceFiles(join("src", feature)).filter((file) => /["'][^"']*\/concepts(\/[^"']*)?["']/.test(readFileSync(file, "utf8")));
      expect(offenders).toEqual([]);
    });
  }
});
