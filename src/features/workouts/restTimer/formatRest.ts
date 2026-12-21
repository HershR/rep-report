/**
 * A rest length or countdown as M:SS - minutes unpadded, seconds padded
 * (65 → "1:05", 600 → "10:00"). Every place that shows a rest uses this.
 */
export function formatRest(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const remaining = clamped % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}
