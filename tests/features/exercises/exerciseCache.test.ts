import { QueryClient } from "@tanstack/react-query";

import {
  refreshFavorites,
  restoreFavorites,
  snapshotFavorites,
} from "@/features/exercises/hooks/exerciseCache";
import { exerciseKeys } from "@/features/exercises/queryKeys";
import type { Exercise } from "@/features/exercises/types";

const bench = { id: "e-1", wgerExerciseId: 73, name: "Bench" } as Exercise;

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient();
  queryClient.setQueryData(exerciseKeys.favoriteList(), [bench]);
  queryClient.setQueryData(exerciseKeys.favoriteWgerIds(), [73]);
});

afterEach(() => {
  queryClient.clear();
});

describe("favorites optimistic-update helpers", () => {
  test("a snapshot taken before an optimistic update rolls it back", async () => {
    const snapshot = await snapshotFavorites(queryClient);
    queryClient.setQueryData(exerciseKeys.favoriteList(), []);
    queryClient.setQueryData(exerciseKeys.favoriteWgerIds(), [73, 91]);

    restoreFavorites(queryClient, snapshot);

    expect(queryClient.getQueryData(exerciseKeys.favoriteList())).toEqual([
      bench,
    ]);
    expect(queryClient.getQueryData(exerciseKeys.favoriteWgerIds())).toEqual([
      73,
    ]);
  });

  test("no snapshot, no rollback", () => {
    restoreFavorites(queryClient, undefined);
    expect(queryClient.getQueryData(exerciseKeys.favoriteWgerIds())).toEqual([
      73,
    ]);
  });

  test("a refresh invalidates favorites and details but never a WGER search", async () => {
    const search = exerciseKeys.search({
      query: "bench",
      categoryIds: [],
      equipmentIds: [],
      muscleIds: [],
    });
    const detail = exerciseKeys.detail("wger", "73");
    queryClient.setQueryData(search, { pages: [], pageParams: [] });
    queryClient.setQueryData(detail, null);

    await refreshFavorites(queryClient);

    const isInvalidated = (key: readonly unknown[]) =>
      queryClient.getQueryState(key)?.isInvalidated;
    expect(isInvalidated(exerciseKeys.favoriteList())).toBe(true);
    expect(isInvalidated(exerciseKeys.favoriteWgerIds())).toBe(true);
    expect(isInvalidated(detail)).toBe(true);
    expect(isInvalidated(search)).toBe(false);
  });
});
