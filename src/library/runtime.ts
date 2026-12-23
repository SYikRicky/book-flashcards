import { resolve } from "node:path";
import type Database from "better-sqlite3";
import { type ConceptSink, createConceptSink } from "../concepts";
import { openDb } from "../core/db";
import { ClaudeCliGenerator, type CardGenerator, ClaudeFigureGenerator, FakeFigureGenerator, FakeGenerator, type FigureCardGenerator, JobTable } from "../generation";

export interface Runtime {
  db: Database.Database;
  jobs: JobTable;
  generator: CardGenerator;
  figureGenerator: FigureCardGenerator;
  sink: ConceptSink;
  extractedRoot: string;
}

const globalForRuntime = globalThis as { __flashcardsRuntime?: Runtime };

/** Process-wide singletons, kept on globalThis so Next's dev reloads do not reopen the DB or drop jobs. */
export function getRuntime(): Runtime {
  globalForRuntime.__flashcardsRuntime ??= {
    db: openDb(),
    jobs: new JobTable(),
    generator: process.env.GENERATOR === "fake" ? new FakeGenerator() : new ClaudeCliGenerator(),
    figureGenerator: process.env.GENERATOR === "fake" ? new FakeFigureGenerator() : new ClaudeFigureGenerator(),
    sink: createConceptSink(process.env),
    extractedRoot: resolve(/*turbopackIgnore: true*/ process.env.EXTRACTED_DIR ?? "data/extracted"),
  };
  return globalForRuntime.__flashcardsRuntime;
}
