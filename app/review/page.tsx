import { getReviewPayload, getRuntime } from "../../src/library";
import { ReviewSession } from "../../src/review/components/ReviewSession";
import { submitReviewAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const { items, counters, newWaiting } = await getReviewPayload(getRuntime().db, new Date());
  return <ReviewSession items={items} counters={counters} newWaiting={newWaiting} grade={submitReviewAction} />;
}
