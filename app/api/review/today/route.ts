import { getReviewPayload, getRuntime } from "../../../../src/library";

export const dynamic = "force-dynamic";

/** Today's review queue as JSON; the service worker keeps the last good copy for offline review. */
export async function GET(): Promise<Response> {
  const payload = await getReviewPayload(getRuntime().db, new Date());
  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
}
