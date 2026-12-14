/** A random id for one review; works on plain-http origins where `crypto.randomUUID` is missing. */
export function newClientReviewId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
