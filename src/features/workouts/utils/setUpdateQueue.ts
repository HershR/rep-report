import type { SetValuesPatch } from "@/features/workouts/types";

export type { SetValuesPatch };

type Commit = (setId: string, values: SetValuesPatch) => Promise<unknown>;

/**
 * Debounces set-field edits per set before they are written. Pure (timers
 * only), so the rules are tested without React:
 *
 * - edits to one set merge, and the newest field value wins
 * - `take` hands a set's pending edit to a write that is about to happen
 *   anyway (logging the set), so it lands in that one write
 * - `drop` forgets edits for sets that are being deleted, so a late write can't
 *   hit a row that no longer exists ("Workout set not found")
 * - `flush` writes everything now, and rejects if any write failed
 */
export class SetUpdateQueue {
  private readonly pending = new Map<string, SetValuesPatch>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private commit: Commit,
    private readonly delayMs: number,
  ) {}

  /** Swaps the writer (e.g. a newer mutation function) without losing pending edits. */
  setCommit(commit: Commit): void {
    this.commit = commit;
  }

  schedule(setId: string, values: SetValuesPatch): void {
    this.pending.set(setId, { ...this.pending.get(setId), ...values });
    this.clearTimer(setId);
    this.timers.set(
      setId,
      setTimeout(() => {
        const latest = this.take(setId);
        // A failure is reported by the global mutation toast; nothing waits on
        // this write, so don't leave an unhandled rejection behind.
        this.commit(setId, latest).catch(() => {});
      }, this.delayMs),
    );
  }

  /** Removes and returns a set's pending edit (empty if there is none). */
  take(setId: string): SetValuesPatch {
    const values = this.pending.get(setId) ?? {};
    this.pending.delete(setId);
    this.clearTimer(setId);
    return values;
  }

  drop(setIds: Iterable<string>): void {
    for (const setId of setIds) this.take(setId);
  }

  has(setId: string): boolean {
    return this.pending.has(setId);
  }

  async flush(): Promise<void> {
    const entries = [...this.pending.keys()].map(
      (setId) => [setId, this.take(setId)] as const,
    );
    const results = await Promise.allSettled(
      entries.map(([setId, values]) => this.commit(setId, values)),
    );
    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (failed) throw failed.reason;
  }

  /** Removes and returns every pending edit, without writing any. */
  takeAll(): Map<string, SetValuesPatch> {
    const entries = new Map(
      [...this.pending.keys()].map(
        (setId) => [setId, this.take(setId)] as const,
      ),
    );
    return entries;
  }

  /**
   * Puts back edits taken with `takeAll` (e.g. when the action they were taken
   * for failed). Anything typed since stays on top of them.
   */
  restore(entries: Map<string, SetValuesPatch>): void {
    for (const [setId, values] of entries) {
      this.schedule(setId, { ...values, ...this.pending.get(setId) });
    }
  }

  private clearTimer(setId: string): void {
    const timer = this.timers.get(setId);
    if (timer !== undefined) clearTimeout(timer);
    this.timers.delete(setId);
  }
}
