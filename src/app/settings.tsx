import Constants from "expo-constants";
import { useRouter } from "expo-router";
import {
  FileSpreadsheet,
  FolderDown,
  Ruler,
  Share2,
  Timer,
  TimerReset,
  Trash2,
  Upload,
} from "lucide-react-native";
import { useState } from "react";
import { Switch } from "react-native";
import { toast } from "sonner-native";

import {
  CustomScreen,
  ListRow,
  ScreenHeader,
  Segmented,
  type SegmentedOption,
} from "@/components/common";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Text } from "@/components/ui/text";
import {
  useDataManagement,
  type ExportDestination,
} from "@/features/backup/hooks/useDataManagement";
import { restoreErrorDescription } from "@/features/backup/errors";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import type { UnitSystem } from "@/features/settings/utils/unitSystem";
import { THEME } from "@/lib/theme";

/**
 * Dev-only. Loaded with a `require` behind `__DEV__` rather than imported, so
 * release builds drop it: Metro doesn't tree-shake, and a static import would
 * ship the demo seed and its exercise fixtures.
 */
type DeveloperSectionModule =
  typeof import("@/features/developer/components/DeveloperSection");

/* eslint-disable @typescript-eslint/no-require-imports */
const DeveloperSection = __DEV__
  ? (
      require("@/features/developer/components/DeveloperSection") as DeveloperSectionModule
    ).DeveloperSection
  : null;
/* eslint-enable @typescript-eslint/no-require-imports */

const REST_TIMER_PRESETS = [
  { label: "60s", value: 60 },
  { label: "90s", value: 90 },
  { label: "2m", value: 120 },
  { label: "3m", value: 180 },
] as const;

const UNIT_SYSTEMS = [
  { label: "Metric", value: "metric" },
  { label: "Imperial", value: "imperial" },
] as const satisfies readonly SegmentedOption<UnitSystem>[];

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function SettingsScreen() {
  const router = useRouter();
  const {
    unitSystem,
    setUnitSystem,
    restTimerEnabled,
    restTimerDefaultSeconds,
    updateAppSettings,
  } = useAppSettings();
  const { exportData, exportWorkoutsCsv, restoreData, deleteAllData, isBusy } =
    useDataManagement();
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const onExport = async (destination: ExportDestination) => {
    try {
      const outcome = await exportData(destination);
      if (outcome.status === "saved") {
        toast.success("Backup saved", { description: outcome.fileName });
      }
    } catch (error) {
      toast.error("Export failed", {
        description: errorMessage(error, "Please try again."),
      });
    }
  };

  const onExportCsv = async () => {
    try {
      const outcome = await exportWorkoutsCsv();
      if (outcome.status === "empty") {
        toast("No finished workouts to export yet");
      }
    } catch (error) {
      toast.error("Export failed", {
        description: errorMessage(error, "Please try again."),
      });
    }
  };

  const onRestore = async () => {
    try {
      const outcome = await restoreData();
      if (outcome === "cancelled") return;
      toast.success("Backup restored");
      // Everything on screen came from the old data, so start again from Home.
      // A backup without a profile flips the root guard to onboarding instead.
      router.dismissTo("/(tabs)/home");
    } catch (error) {
      // A bad file is rejected before anything is touched, and a failure
      // part-way through puts the previous data back.
      toast.error("Restore failed", {
        description: restoreErrorDescription(error),
      });
    }
  };

  const onDeleteAll = async () => {
    try {
      await deleteAllData();
      // No navigation: the profile is gone, so the root guard swaps the whole
      // stack for onboarding once the profile query refetches.
      toast("All data deleted");
    } catch (error) {
      toast.error("Delete failed", {
        description: errorMessage(error, "Please try again."),
      });
    }
  };

  return (
    <CustomScreen scroll contentContainerStyle={{ paddingBottom: 24 }}>
      <ScreenHeader title="Settings" />

      <Text variant="sectionLabel" className="mb-1 mt-6">
        UNITS
      </Text>
      <ListRow
        icon={Ruler}
        label="Unit system"
        trailing={
          <Segmented
            options={UNIT_SYSTEMS}
            value={unitSystem}
            onChange={(system) => void setUnitSystem(system)}
          />
        }
      />

      <Text variant="sectionLabel" className="mb-1 mt-6">
        REST TIMER
      </Text>
      <ListRow
        icon={Timer}
        label="Rest timer"
        trailing={
          <Switch
            value={restTimerEnabled}
            onValueChange={(on) =>
              void updateAppSettings({ restTimerEnabled: on })
            }
            trackColor={{ false: THEME.border, true: THEME.primary }}
            // Left unset, Android paints the thumb Material blue, which
            // belongs to no palette in this app.
            thumbColor={
              restTimerEnabled ? THEME.primaryForeground : THEME.foreground
            }
            ios_backgroundColor={THEME.border}
          />
        }
      />
      <ListRow
        icon={TimerReset}
        label="Default rest"
        trailing={
          <Segmented
            options={REST_TIMER_PRESETS}
            value={restTimerDefaultSeconds}
            onChange={(seconds) =>
              void updateAppSettings({ restTimerDefaultSeconds: seconds })
            }
          />
        }
      />

      <Text variant="sectionLabel" className="mb-1 mt-6">
        DATA
      </Text>
      <Text variant="body" className="text-text-3 mb-2">
        Everything is stored on this device only. Save a backup before
        reinstalling or switching phones.
      </Text>
      <ListRow
        icon={FolderDown}
        label="Save backup to device"
        disabled={isBusy}
        onPress={() => void onExport("device")}
      />
      <ListRow
        icon={Share2}
        label="Share backup"
        disabled={isBusy}
        onPress={() => void onExport("share")}
      />
      <ListRow
        icon={FileSpreadsheet}
        label="Export workouts as CSV"
        disabled={isBusy}
        onPress={() => void onExportCsv()}
      />
      <ListRow
        icon={Upload}
        label="Restore from backup"
        disabled={isBusy}
        onPress={() => setRestoreConfirmOpen(true)}
      />
      <ListRow
        icon={Trash2}
        label="Delete all data"
        destructive
        disabled={isBusy}
        onPress={() => setDeleteConfirmOpen(true)}
      />

      {DeveloperSection ? <DeveloperSection /> : null}

      <Text variant="meta" className="text-text-4 mt-8 text-center">
        {`REP REPORT ${Constants.expoConfig?.version ?? ""}`.trim()}
      </Text>

      <ConfirmDialog
        open={restoreConfirmOpen}
        onOpenChange={setRestoreConfirmOpen}
        title="Restore from a backup?"
        description="This replaces everything on this device - workouts, templates, saved exercises, measurements and settings, including a workout in progress. Save a backup first if you want to keep what's here."
        confirmLabel="Choose file"
        destructive
        onConfirm={() => {
          setRestoreConfirmOpen(false);
          void onRestore();
        }}
      />
      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete all data?"
        description="Permanently deletes every workout, template, saved exercise and measurement on this device. This can't be undone."
        confirmLabel="Delete everything"
        destructive
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          void onDeleteAll();
        }}
      />
    </CustomScreen>
  );
}
