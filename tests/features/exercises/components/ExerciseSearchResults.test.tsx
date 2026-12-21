import { fireEvent, render, screen } from "@testing-library/react-native";

import { ExerciseSearchResults } from "@/features/exercises/components/search/ExerciseSearchResults";
import type { UseExerciseSearchResult } from "@/features/exercises/hooks/useExerciseSearch";
import { buildSearchListRows } from "@/features/exercises/searchFilters";
import type { Exercise } from "@/features/exercises/types";

const T = "2026-01-01T00:00:00.000Z";

function exercise(id: string, name: string): Exercise {
  return {
    id,
    wgerExerciseId: null,
    name,
    description: null,
    category: "Chest",
    equipment: [],
    primaryMuscles: [],
    secondaryMuscles: [],
    imageUrl: null,
    source: "custom",
    trackingType: "weight_reps",
    isFavorite: true,
    archivedAt: null,
    createdAt: T,
    updatedAt: T,
  };
}

const OFFLINE: UseExerciseSearchResult = {
  debouncedQuery: "press",
  items: [],
  total: 0,
  isLoading: false,
  isPlaceholderData: false,
  isFetchingNextPage: false,
  hasNextPage: false,
  fetchNextPage: jest.fn(),
  isError: true,
  isNextPageError: false,
  isUnavailable: true,
  error: new Error("offline"),
  refetch: jest.fn(),
};

const PRESSES = [
  exercise("a", "Bench Press"),
  exercise("b", "Leg Press"),
  exercise("c", "Overhead Press"),
  exercise("d", "Shoulder Press"),
];

function renderResults(local: Exercise[], localExpanded = false) {
  const handlers = {
    onOpenExercise: jest.fn(),
    onOpenLocalExercise: jest.fn(),
    onToggleFavorite: jest.fn(),
    onToggleLocalFavorite: jest.fn(),
    onShowAllLocal: jest.fn(),
    onClearFilters: jest.fn(),
    onCreateCustom: jest.fn(),
    onOpenSaved: jest.fn(),
  };
  render(
    <ExerciseSearchResults
      results={OFFLINE}
      rows={buildSearchListRows({
        local,
        favoriteWgerIds: undefined,
        localExpanded,
        remote: null,
      })}
      hasLocalMatches={local.length > 0}
      emptyState={{ message: "No results", actions: [] }}
      {...handlers}
    />,
  );
  return handlers;
}

test("offline, the user's own matches still show, above a connection note", () => {
  const handlers = renderResults(PRESSES);

  expect(screen.getByText("YOUR EXERCISES · 4")).toBeTruthy();
  expect(screen.getByText("Bench Press")).toBeTruthy();
  expect(screen.queryByText("Shoulder Press")).toBeNull();
  expect(
    screen.getByText("The exercise library needs a connection"),
  ).toBeTruthy();
  expect(screen.queryByText("Search needs a connection")).toBeNull();

  fireEvent.press(screen.getByText(/Show 1 more/));
  expect(handlers.onShowAllLocal).toHaveBeenCalled();

  fireEvent.press(screen.getByText("Leg Press"));
  expect(handlers.onOpenLocalExercise).toHaveBeenCalledWith(PRESSES[1]);
});

test("offline with no local match, it points at what works offline", () => {
  const handlers = renderResults([]);

  expect(screen.getByText("Search needs a connection")).toBeTruthy();
  fireEvent.press(screen.getByText("Create custom exercise"));
  expect(handlers.onCreateCustom).toHaveBeenCalledWith("");
});
