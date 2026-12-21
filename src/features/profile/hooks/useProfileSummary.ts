import {
  useLatestMeasurements,
  useMeasurementHistory,
} from "@/features/measurements/hooks/useMeasurements";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { useProfile } from "@/features/profile/hooks/useProfile";
import {
  ageLabel,
  heightLabel,
  initialsOf,
  memberSinceLabel,
  weightChangeLabel,
  weightLabel,
} from "@/features/profile/utils/profileSummary";
import { useWorkoutActivity } from "@/features/workouts/hooks/useWorkoutActivity";
import { useToday } from "@/hooks/useToday";

/** Everything the Profile tab's header, stats and rows display, as text. */
export function useProfileSummary() {
  const { profile, isLoading } = useProfile();
  const { weightUnit, heightUnit } = useAppSettings();
  // Weight needs its history for the change since the previous weigh-in;
  // height only ever shows its latest value.
  const weight = useMeasurementHistory("weight");
  const { latest } = useLatestMeasurements();
  const { dailyTotals } = useWorkoutActivity();
  const today = useToday();

  const sessionTotal = dailyTotals.reduce(
    (total, day) => total + day.sessionCount,
    0,
  );
  const latestWeightKg = weight.latest?.value ?? null;

  return {
    isLoading,
    displayName: profile?.displayName ?? "Your name",
    initials: initialsOf(profile?.displayName),
    memberSince: memberSinceLabel(profile?.createdAt, sessionTotal),
    age: ageLabel(profile?.dateOfBirth, today),
    weight: weightLabel(latestWeightKg, weightUnit),
    weightChange: weightChangeLabel(
      latestWeightKg,
      weight.previous?.value ?? null,
      weightUnit,
    ),
    height: heightLabel(latest.height?.value ?? null, heightUnit),
    units: `${weightUnit} · ${heightUnit}`,
  };
}
