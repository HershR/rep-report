import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createMeasurement,
  deleteMeasurement,
  getLatestMeasurementByType,
  listMeasurements,
  updateMeasurement,
} from "@/features/measurements/repositories/measurementRepository";
import type { SupportedMeasurementType } from "@/features/measurements/types";

function keyForType(type: SupportedMeasurementType) {
  return ["measurements", type] as const;
}

function latestKeyForType(type: SupportedMeasurementType) {
  return ["latest-measurement", type] as const;
}

export function useMeasurements(type: SupportedMeasurementType) {
  const queryClient = useQueryClient();

  const historyQuery = useQuery({
    queryKey: keyForType(type),
    queryFn: () => listMeasurements(type),
  });

  const latestQuery = useQuery({
    queryKey: latestKeyForType(type),
    queryFn: () => getLatestMeasurementByType(type),
  });

  // Returned from onSuccess, so `mutateAsync` resolves only once the history,
  // chart and "latest" readouts show the change.
  const refreshType = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keyForType(type) }),
      queryClient.invalidateQueries({ queryKey: latestKeyForType(type) }),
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
    history: historyQuery.data ?? [],
    latest: latestQuery.data ?? null,
    isLoading: historyQuery.isLoading || latestQuery.isLoading,
    error: historyQuery.error ?? latestQuery.error ?? null,
    refetch: () => {
      void historyQuery.refetch();
      void latestQuery.refetch();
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
