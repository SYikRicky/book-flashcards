import { isAbsolute, relative, resolve, sep } from "node:path";

/** Resolves `relativePath` under `root`, or returns null if it would escape it (path traversal guard). */
export function resolveWithin(root: string, relativePath: string): string | null {
  if (isAbsolute(relativePath)) return null;
  const target = resolve(root, relativePath);
  const inside = relative(root, target);
  return inside === "" || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside) ? null : target;
}
