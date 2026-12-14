import { resolve } from "node:path";

/** Resolves a path under the project root; pnpm scripts, Vitest and Next all run with it as cwd. */
export const fromProjectRoot = (...segments: string[]): string => resolve(/*turbopackIgnore: true*/ process.cwd(), ...segments);
