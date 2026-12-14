import type { Rating } from "../scheduling";

export interface ReviewCardView {
  id: string;
  kind: "review" | "new";
  type: "qa" | "cloze";
  front: string;
  back: string;
  quote: string;
  sourcePage: number;
  figure?: { url: string; caption?: string | undefined };
  /** Label of the next interval under each grade, e.g. `{ 1: "1m", 3: "10m" }`. */
  intervals: Record<Rating, string>;
}
