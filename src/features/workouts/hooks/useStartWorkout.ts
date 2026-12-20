import { useRouter } from "expo-router";
import { toast } from "sonner-native";

import { useActiveWorkout } from "@/features/workouts/hooks/useActiveWorkout";

export type StartWorkoutChoice =
  | { kind: "empty" }
  | { kind: "template"; templateId: string; name: string };

/**
 * Starts a workout from anywhere in the app. Only one workout can run (the
 * database enforces it), so with one already in progress this reopens it and
 * says why, rather than appearing to start the chosen template and quietly
 * showing the old workout instead.
 */
export function useStartWorkout(): (choice: StartWorkoutChoice) => void {
  const router = useRouter();
  const { activeWorkout } = useActiveWorkout();

  return (choice) => {
    if (activeWorkout?.status === "active") {
      toast("A workout is already in progress", {
        description: "Finish or discard it to start another.",
      });
      router.navigate({
        pathname: "/workout/active",
        params: { sessionId: activeWorkout.id },
      });
      return;
    }

    router.push({
      pathname: "/workout/active",
      params:
        choice.kind === "empty"
          ? { name: "Workout" }
          : { templateId: choice.templateId, name: choice.name },
    });
  };
}
