import {
  SetUpdateQueue,
  type SetValuesPatch,
} from "@/features/workouts/utils/setUpdateQueue";

type Call = [string, SetValuesPatch];

function createQueue(
  commit?: (setId: string, values: SetValuesPatch) => Promise<unknown>,
) {
  const calls: Call[] = [];
  const queue = new SetUpdateQueue((setId, values) => {
    calls.push([setId, values]);
    return commit ? commit(setId, values) : Promise.resolve();
  }, 400);
  return { queue, calls };
}

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

test("edits to one set merge into a single debounced write", () => {
  const { queue, calls } = createQueue();
  queue.schedule("a", { distance: 1 });
  jest.advanceTimersByTime(300);
  queue.schedule("a", { durationSeconds: 60 });
  queue.schedule("a", { distance: 2 });
  jest.advanceTimersByTime(399);
  expect(calls).toEqual([]);
  jest.advanceTimersByTime(1);
  expect(calls).toEqual([["a", { distance: 2, durationSeconds: 60 }]]);
  expect(queue.has("a")).toBe(false);
});

test("take hands the pending edit to the caller and cancels its write", () => {
  const { queue, calls } = createQueue();
  queue.schedule("a", { reps: 5 });
  expect(queue.take("a")).toEqual({ reps: 5 });
  expect(queue.take("a")).toEqual({});
  jest.runAllTimers();
  expect(calls).toEqual([]);
});

test("dropping a deleted set's edit keeps Finish's flush from failing (review M5)", async () => {
  const deleted = new Set<string>();
  const { queue, calls } = createQueue(async (setId) => {
    if (deleted.has(setId)) throw new Error("Workout set not found");
  });
  queue.schedule("a", { distance: 1 });
  queue.schedule("b", { distance: 2 });

  deleted.add("a");
  queue.drop(["a"]);

  await expect(queue.flush()).resolves.toBeUndefined();
  expect(calls).toEqual([["b", { distance: 2 }]]);
  jest.runAllTimers();
  expect(calls).toHaveLength(1);
});

test("flush writes everything at once and rejects if any write failed", async () => {
  const { queue, calls } = createQueue(async (setId) => {
    if (setId === "bad") throw new Error("disk full");
  });
  queue.schedule("good", { reps: 1 });
  queue.schedule("bad", { reps: 2 });
  await expect(queue.flush()).rejects.toThrow("disk full");
  // Both were attempted; nothing is left pending.
  expect(calls.map(([id]) => id).sort()).toEqual(["bad", "good"]);
  expect(queue.has("good") || queue.has("bad")).toBe(false);
});

test("a failed debounced write does not surface as an unhandled rejection", async () => {
  const { queue } = createQueue(() => Promise.reject(new Error("nope")));
  queue.schedule("a", { reps: 1 });
  jest.runAllTimers();
  // If the rejection were unhandled, jest would fail the test run.
  await Promise.resolve();
});

test("takeAll holds every pending edit back, and restore puts it under newer ones", () => {
  const { queue, calls } = createQueue();
  queue.schedule("a", { distance: 1, durationSeconds: 60 });
  queue.schedule("b", { distance: 2 });

  const held = queue.takeAll();
  jest.advanceTimersByTime(1000);
  expect(calls).toEqual([]);

  // Typed while the action that took them was running.
  queue.schedule("a", { distance: 5 });
  queue.restore(held);
  jest.advanceTimersByTime(400);
  expect(calls).toEqual([
    ["a", { distance: 5, durationSeconds: 60 }],
    ["b", { distance: 2 }],
  ]);
});
