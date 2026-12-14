import { exportCsv } from "../../../../src/export";
import { getRuntime } from "../../../../src/library";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  try {
    return new Response(exportCsv(getRuntime().db, slug), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${slug}.csv"` },
    });
  } catch {
    return new Response("Unknown book", { status: 404 });
  }
}
