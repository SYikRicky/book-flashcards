import { jobKey } from "../../../../../src/generation";
import { getRuntime } from "../../../../../src/library";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string; n: string }> }) {
  const { slug, n } = await params;
  const job = getRuntime().jobs.get(jobKey(slug, Number(n)));
  return Response.json(job ?? { status: "idle" }, { headers: { "Cache-Control": "no-store" } });
}
