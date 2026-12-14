import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { getBookDir, resolveWithin } from "../../../../../src/books";
import { getRuntime } from "../../../../../src/library";

const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; path: string[] }> }) {
  const { slug, path } = await params;
  const dir = getBookDir(getRuntime().db, slug);
  const file = dir ? resolveWithin(dir, path.map(decodeURIComponent).join("/")) : null;
  const type = file ? TYPES[extname(file).toLowerCase()] : undefined;
  if (!file || !type) return new Response("Not found", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(file)), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
