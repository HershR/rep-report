import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { CustomExerciseForm } from "@/features/exercises/components/CustomExerciseForm";
import type { Exercise } from "@/features/exercises/types";

const T = "2026-01-01T00:00:00.000Z";
const benchPress: Exercise = {
  id: "bench",
  wgerExerciseId: null,
  name: "Bench Press",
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

jest.mock("@/features/exercises/repositories/exerciseRepository", () => ({
  listLibraryExercises: jest.fn(async () => [benchPress]),
}));

function renderForm(props: Partial<Parameters<typeof CustomExerciseForm>[0]>) {
  const queryClient = new QueryClient({
    // No garbage-collection timer left running once the test unmounts.
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CustomExerciseForm onSave={jest.fn()} {...props} />
    </QueryClientProvider>,
  );
}

const WARNING = /already have an exercise called Bench Press/;

test("warns when the name matches one of the user's exercises", async () => {
  renderForm({});
  const name = screen.getByPlaceholderText("Exercise name");

  fireEvent.changeText(name, "  bench   press");
  expect(await screen.findByText(WARNING)).toBeTruthy();

  fireEvent.changeText(name, "Bench press 2");
  expect(screen.queryByText(WARNING)).toBeNull();
});

test("the exercise being edited isn't a duplicate of itself", async () => {
  renderForm({
    exerciseId: "bench",
    initialValues: {
      name: "Bench Press",
      description: "",
      category: "Chest",
      equipment: [],
      primaryMuscles: [],
      secondaryMuscles: [],
      trackingType: "weight_reps",
    },
    submitLabel: "Save changes",
  });

  expect(await screen.findByText("Save changes")).toBeTruthy();
  expect(screen.queryByText(WARNING)).toBeNull();
});

test("saving still works with a duplicate name", async () => {
  const onSave = jest.fn();
  renderForm({ onSave });

  fireEvent.changeText(
    screen.getByPlaceholderText("Exercise name"),
    "Bench Press",
  );
  // The category chip; "Chest" is a muscle too, further down.
  fireEvent.press(screen.getAllByText("Chest")[0]);
  await screen.findByText(WARNING);
  fireEvent.press(screen.getByText("Create exercise"));

  await screen.findByText(WARNING);
  expect(onSave).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Bench Press", category: "Chest" }),
  );
});
