import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { DistanceUnit, HeightUnit, WeightUnit } from "@/db/schema";
import {
  getAppSettings,
  updateAppSettings,
} from "@/features/profile/repositories/appSettingsRepository";

export const APP_SETTINGS_QUERY_KEY = ["app-settings"] as const;

/**
 * The root layout loads this before mounting any screen, and a restore or wipe
 * refetches it in place rather than resetting it, so screens never see the
 * defaults below while real settings exist. A metric user's input briefly
 * parsed as lb used to be stored that way.
 */
export const appSettingsQueryOptions = queryOptions({
  queryKey: APP_SETTINGS_QUERY_KEY,
  queryFn: getAppSettings,
});

/**
 * What every screen shows if settings are missing. Matches the seeded
 * defaults (`src/db/seed.ts`), so the first frame never disagrees with the
 * second - screens used to fall back to "kg" in some places and "lb" in others.
 */
const DEFAULTS = {
  weightUnit: "lb" as WeightUnit,
  heightUnit: "in" as HeightUnit,
  distanceUnit: "mi" as DistanceUnit,
  restTimerEnabled: true,
  restTimerDefaultSeconds: 90,
};

export function useAppSettings() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(appSettingsQueryOptions);

  const updateMutation = useMutation({
    mutationFn: updateAppSettings,
    onSuccess: (row) => {
      if (row) queryClient.setQueryData(APP_SETTINGS_QUERY_KEY, row);
      else void queryClient.invalidateQueries({ queryKey: APP_SETTINGS_QUERY_KEY });
    },
  });

  const settings = settingsQuery.data;
  return {
    appSettings: settings ?? null,
    weightUnit: settings?.weightUnit ?? DEFAULTS.weightUnit,
    heightUnit: settings?.heightUnit ?? DEFAULTS.heightUnit,
    distanceUnit: settings?.distanceUnit ?? DEFAULTS.distanceUnit,
    restTimerEnabled: settings?.restTimerEnabled ?? DEFAULTS.restTimerEnabled,
    restTimerDefaultSeconds: settings?.restTimerDefaultSeconds ?? DEFAULTS.restTimerDefaultSeconds,
    isLoading: settingsQuery.isLoading,
    error: settingsQuery.error ?? null,
    refetch: settingsQuery.refetch,
    updateAppSettings: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
  };
}
