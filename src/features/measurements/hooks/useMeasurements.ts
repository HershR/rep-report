import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { measurementKeys } from "@/features/measurements/queryKeys";
import {
  createMeasurement,
  deleteMeasurement,
  getLatestMeasurements,
  listMeasurements,
  updateMeasurement,
} from "@/features/measurements/repositories/measurementRepository";
import type { SupportedMeasurementType } from "@/features/measurements/types";

const historyQueryOptions = (type: SupportedMeasurementType) =>
  queryOptions({
    queryKey: measurementKeys.history(type),
    queryFn: () => listMeasurements(type),
  });

/** One type's history, oldest first, read-only. */
export function useMeasurementHistory(type: SupportedMeasurementType) {
  const historyQuery = useQuery(historyQueryOptions(type));
  const history = historyQuery.data ?? [];
  return {
    history,
    /** The last entry of the history, so the two can never disagree. */
    latest: history.at(-1) ?? null,
    /** The entry before the latest one, for "change since last time". */
    previous: history.at(-2) ?? null,
    isLoading: historyQuery.isLoading,
    error: historyQuery.error ?? null,
    refetch: historyQuery.refetch,
  };
}

/** The latest entry of every type, in one query (see `getLatestMeasurements`). */
export function useLatestMeasurements() {
  const latestQuery = useQuery({
    queryKey: measurementKeys.latestByType(),
    queryFn: getLatestMeasurements,
  });
  return {
    latest: latestQuery.data ?? {},
    isLoading: latestQuery.isLoading,
    error: latestQuery.error ?? null,
    refetch: latestQuery.refetch,
  };
}

/** One type's history plus the writes that change it. */
export function useMeasurements(type: SupportedMeasurementType) {
  const queryClient = useQueryClient();
  const { history, latest, isLoading, error, refetch } =
    useMeasurementHistory(type);

  // Every query a measurement write can change: this type's history (which
  // also yields its latest entry) and the latest-of-every-type readouts.
  // Returned from onSuccess, so `mutateAsync` resolves only once the history,
  // chart and "latest" readouts show the change.
  const refreshType = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: measurementKeys.history(type),
      }),
      queryClient.invalidateQueries({
        queryKey: measurementKeys.latestByType(),
      }),
    ]);

  const addMeasurementMutation = useMutation({
    /** `value` is canonical: kg for weight, cm for every other type. */
    mutationFn: (input: {
      value: number;
      measuredAt?: string;
      notes?: string | null;
    }) =>
      createMeasurement({
        measurementType: type,
        value: input.value,
        measuredAt: input.measuredAt,
        notes: input.notes ?? null,
      }),
    onSuccess: refreshType,
    // The entry form says so inline and keeps what was typed.
    meta: { handlesErrors: true },
  });

  const updateMeasurementMutation = useMutation({
    /** `value` is canonical: kg for weight, cm for every other type. */
    mutationFn: (input: { id: string; value: number }) =>
      updateMeasurement(input.id, { value: input.value }),
    onSuccess: refreshType,
    // The edit sheet says so inline and stays open.
    meta: { handlesErrors: true },
  });

  const deleteMeasurementMutation = useMutation({
    mutationFn: (id: string) => deleteMeasurement(id),
    onSuccess: refreshType,
  });

  return {
    history,
    latest,
    isLoading,
    error,
    refetch: () => {
      void refetch();
    },
    addMeasurement: addMeasurementMutation.mutateAsync,
    isAdding: addMeasurementMutation.isPending,
    updateMeasurement: updateMeasurementMutation.mutateAsync,
    isUpdating: updateMeasurementMutation.isPending,
    // Fire-and-forget: a failure surfaces through the global mutation toast.
    deleteMeasurement: deleteMeasurementMutation.mutate,
    isDeleting: deleteMeasurementMutation.isPending,
  };
}
