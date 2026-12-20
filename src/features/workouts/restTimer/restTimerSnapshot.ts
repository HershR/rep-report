/**
 * What the rest timer keeps on disk so a running rest survives the app being
 * killed: just when it ends and how long it was. Pure - the storage calls live
 * in `restTimerStore`.
 */

export const REST_TIMER_STORAGE_KEY = "rest-timer";

export type PersistedRest = {
  /** Epoch ms the rest ends. */
  endsAt: number;
  /** Duration the rest was started with, for the progress bar. */
  totalSeconds: number;
};

export type RestoredRest =
  | { kind: "none" }
  /** A rest was running but has ended since; the OS alert covered it. */
  | { kind: "expired" }
  | { kind: "running"; rest: PersistedRest; remainingSeconds: number };

export function secondsUntil(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function serializeRest(rest: PersistedRest): string {
  return JSON.stringify(rest);
}

function isPersistedRest(value: unknown): value is PersistedRest {
  if (typeof value !== "object" || value === null) return false;
  const { endsAt, totalSeconds } = value as Record<string, unknown>;
  return (
    typeof endsAt === "number" &&
    Number.isFinite(endsAt) &&
    typeof totalSeconds === "number" &&
    Number.isFinite(totalSeconds) &&
    totalSeconds > 0
  );
}

export function parsePersistedRest(
  raw: string | null,
  now: number,
): RestoredRest {
  if (!raw) return { kind: "none" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { kind: "none" };
  }
  if (!isPersistedRest(parsed)) return { kind: "none" };
  if (parsed.endsAt <= now) return { kind: "expired" };
  return {
    kind: "running",
    rest: parsed,
    remainingSeconds: secondsUntil(parsed.endsAt, now),
  };
}
