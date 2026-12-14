import { readFile, realpath } from "node:fs/promises";
import { extname, sep } from "node:path";
import { getBookDir, resolveWithin } from "../../../../../src/books";
import { getRuntime } from "../../../../../src/library";

const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; path: string[] }> }) {
  const { slug, path } = await params;
  const dir = getBookDir(getRuntime().db, slug);
  const file = dir ? resolveWithin(dir, path.join("/")) : null;
  const type = file ? TYPES[extname(file).toLowerCase()] : undefined;
  if (!dir || !file || !type) return new Response("Not found", { status: 404 });
  try {
    // A symlink inside the book directory must not lead outside it.
    if (!(await realpath(file)).startsWith((await realpath(dir)) + sep)) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(await readFile(file)), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
