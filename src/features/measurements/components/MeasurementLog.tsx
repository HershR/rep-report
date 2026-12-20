import { format } from "date-fns";
import { useState } from "react";

import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Text } from "@/components/ui/text";
import type { Measurement } from "@/db/schema";
import { MeasurementEditSheet } from "@/features/measurements/components/MeasurementEditSheet";
import { MeasurementEntryForm } from "@/features/measurements/components/MeasurementEntryForm";
import { MeasurementHistoryList } from "@/features/measurements/components/MeasurementHistoryList";
import { MeasurementTrendChart } from "@/features/measurements/components/MeasurementTrendChart";
import { useMeasurements } from "@/features/measurements/hooks/useMeasurements";
import {
  chartUnit,
  chartValue,
  formatMeasurement,
  inputModeFor,
} from "@/features/measurements/measurementInput";
import {
  MEASUREMENT_LABELS,
  type SupportedMeasurementType,
} from "@/features/measurements/types";
import { useAppSettings } from "@/features/profile/hooks/useAppSettings";

type MeasurementLogProps = {
  type: SupportedMeasurementType;
  /** Caption prefix for the trend chart, e.g. "Body weight"; omit for no chart. */
  chartLabel?: string;
};

/**
 * One measurement's log: add an entry, see the trend, and tap any past entry
 * to correct or delete it. Values are canonical (kg/cm) everywhere below the
 * input fields; units only come in at the edges, via `useAppSettings`.
 */
export function MeasurementLog({ type, chartLabel }: MeasurementLogProps) {
  const { weightUnit, heightUnit } = useAppSettings();
  const {
    history,
    isLoading,
    error,
    refetch,
    addMeasurement,
    isAdding,
    updateMeasurement,
    isUpdating,
    deleteMeasurement,
  } = useMeasurements(type);
  const [editing, setEditing] = useState<Measurement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Measurement | null>(null);

  const label = MEASUREMENT_LABELS[type];
  const mode = inputModeFor(type, { weightUnit, heightUnit });
  const placeholder =
    mode.kind === "feetInches" ? label : `${label} (${mode.scale.unit})`;

  const onAdd = async (value: number): Promise<boolean> => {
    try {
      await addMeasurement({ value });
      return true;
    } catch (cause) {
      console.error("Failed to add measurement", cause);
      return false;
    }
  };

  const onSave = async (
    entry: Measurement,
    value: number,
  ): Promise<boolean> => {
    try {
      await updateMeasurement({ id: entry.id, value });
      return true;
    } catch (cause) {
      console.error("Failed to update measurement", cause);
      return false;
    }
  };

  const rows = history
    .slice()
    .reverse()
    .map((item) => ({
      id: item.id,
      dateText: format(new Date(item.measuredAt), "PP"),
      valueText: formatMeasurement(item.value, mode),
    }));

  return (
    <>
      <MeasurementEntryForm
        mode={mode}
        placeholder={placeholder}
        isAdding={isAdding}
        onAdd={onAdd}
      />

      {chartLabel && history.length > 0 ? (
        <MeasurementTrendChart
          points={history.map((item) => ({
            t: Date.parse(item.measuredAt),
            value: chartValue(item.value, mode),
          }))}
          caption={`${chartLabel} · ${chartUnit(mode)}`.toUpperCase()}
        />
      ) : null}

      <Text variant="sectionLabel">HISTORY</Text>
      <MeasurementHistoryList
        isLoading={isLoading}
        error={error}
        rows={rows}
        emptyMessage={`No ${label.toLowerCase()} entries yet.`}
        errorMessage={`Couldn't load ${label.toLowerCase()} history`}
        onRetry={refetch}
        onPressRow={(id) =>
          setEditing(history.find((item) => item.id === id) ?? null)
        }
      />

      <MeasurementEditSheet
        entry={editing}
        mode={mode}
        placeholder={placeholder}
        isSaving={isUpdating}
        onClose={() => setEditing(null)}
        onSave={onSave}
        onDelete={(entry) => {
          setEditing(null);
          setPendingDelete(entry);
        }}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="Delete entry?"
        description={
          pendingDelete
            ? `${formatMeasurement(pendingDelete.value, mode)} on ${format(new Date(pendingDelete.measuredAt), "PP")} will be permanently removed.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (pendingDelete) deleteMeasurement(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
