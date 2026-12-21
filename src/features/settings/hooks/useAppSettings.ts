import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { DEFAULT_APP_SETTINGS } from "@/db/schema";
import {
  getAppSettings,
  updateAppSettings,
} from "@/features/settings/repositories/appSettingsRepository";
import {
  unitsForSystem,
  unitSystemOf,
  type UnitSystem,
} from "@/features/settings/utils/unitSystem";
import { settingsKeys } from "@/features/settings/queryKeys";

/**
 * The root layout loads this before mounting any screen, and a restore or wipe
 * refetches it in place rather than resetting it, so screens never see the
 * defaults below while real settings exist. Otherwise a metric user's input
 * could be parsed as lb, the default, and stored that way.
 */
export const appSettingsQueryOptions = queryOptions({
  queryKey: settingsKeys.appSettings(),
  queryFn: getAppSettings,
});

export function useAppSettings() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery(appSettingsQueryOptions);

  const updateMutation = useMutation({
    mutationFn: updateAppSettings,
    onSuccess: (row) => {
      if (row) queryClient.setQueryData(settingsKeys.appSettings(), row);
      else
        void queryClient.invalidateQueries({
          queryKey: settingsKeys.appSettings(),
        });
    },
  });

  const settings = settingsQuery.data;
  // Missing settings show the defaults the row is seeded with, so the first
  // frame never disagrees with the second.
  const heightUnit = settings?.heightUnit ?? DEFAULT_APP_SETTINGS.heightUnit;
  return {
    appSettings: settings ?? null,
    weightUnit: settings?.weightUnit ?? DEFAULT_APP_SETTINGS.weightUnit,
    heightUnit,
    distanceUnit: settings?.distanceUnit ?? DEFAULT_APP_SETTINGS.distanceUnit,
    /** Metric or imperial, as the Settings toggle shows it. */
    unitSystem: unitSystemOf(heightUnit),
    restTimerEnabled:
      settings?.restTimerEnabled ?? DEFAULT_APP_SETTINGS.restTimerEnabled,
    restTimerDefaultSeconds:
      settings?.restTimerDefaultSeconds ??
      DEFAULT_APP_SETTINGS.restTimerDefaultSeconds,
    isLoading: settingsQuery.isLoading,
    error: settingsQuery.error ?? null,
    refetch: settingsQuery.refetch,
    updateAppSettings: updateMutation.mutateAsync,
    /** Switches weight, height and distance units together. */
    setUnitSystem: (system: UnitSystem) =>
      updateMutation.mutateAsync(unitsForSystem(system)),
    isUpdating: updateMutation.isPending,
  };
}
