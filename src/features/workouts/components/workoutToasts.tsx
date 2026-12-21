import * as Haptics from "expo-haptics";
import { Check, Trophy } from "lucide-react-native";
import { toast } from "sonner-native";

import { Icon } from "@/components/ui/icon";
import type { WeightUnit } from "@/db/schema";
import type { SetPrResult } from "@/features/personal-records/types";
import type { FinishWorkoutOutcome } from "@/features/workouts/repositories/activeWorkoutRepository";
import { THEME } from "@/lib/theme";
import { weightToText } from "@/lib/units";

function describePr(pr: SetPrResult, weightUnit: WeightUnit): string {
  const weightPart =
    pr.isWeightPr && pr.weightKg !== null
      ? `${weightToText(pr.weightKg, weightUnit)} ${weightUnit}`
      : null;
  const reps = pr.isRepsPr ? pr.reps : null;

  let stat: string;
  if (weightPart && reps !== null) stat = `${weightPart} × ${reps}`;
  else if (weightPart) stat = weightPart;
  else stat = reps !== null ? `${reps} reps` : "";

  return `${pr.exerciseName} · ${stat}`;
}

export function toastPersonalRecord(
  pr: SetPrResult,
  weightUnit: WeightUnit,
): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  toast.success("New PR!", {
    icon: <Icon as={Trophy} size={18} color={THEME.chart3} />,
    description: describePr(pr, weightUnit),
    duration: 3000,
  });
}

export function toastWorkoutEnded(outcome: FinishWorkoutOutcome): void {
  if (outcome === "discarded") {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    toast("Empty workout discarded", { duration: 2500 });
    return;
  }
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  toast.success("Nice work!", {
    icon: <Icon as={Check} size={18} color={THEME.chart3} />,
    duration: 2500,
  });
}
