import { exportApkg } from "../../../../src/export";
import { getRuntime } from "../../../../src/library";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  try {
    return new Response(Buffer.from(exportApkg(getRuntime().db, slug)), {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${slug}.apkg"` },
    });
  } catch {
    return new Response("Unknown book", { status: 404 });
  }
}
