import { ReviewScreen } from "../../src/review/components/ReviewScreen";
import { submitReviewAction } from "../actions";

export default function ReviewPage() {
  return <ReviewScreen submit={submitReviewAction} />;
}
