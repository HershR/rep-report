import { useState } from "react";
import { View } from "react-native";

import { EmptyState } from "@/components/common";
import { FadeInView } from "@/components/ui/fade-in-view";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { TrackingType, WeightUnit } from "@/db/schema";
import { ExerciseProgressChart } from "@/features/charts/components/ExerciseProgressChart";
import { ExerciseHowTo } from "@/features/exercises/components/detail/ExerciseHowTo";
import { ExerciseRecordsPanel } from "@/features/exercises/components/detail/ExerciseRecordsPanel";
import { isDurationTracked } from "@/features/exercises/tracking";
import type { ExerciseDetail } from "@/features/exercises/types";
import type { ExercisePersonalRecords } from "@/features/personal-records/types";

const TABS = ["details", "records", "charts"] as const;
type ExerciseDetailTab = (typeof TABS)[number];

function isTab(value: string): value is ExerciseDetailTab {
  return (TABS as readonly string[]).includes(value);
}

type ExerciseDetailTabsProps = {
  exercise: ExerciseDetail;
  localExerciseId: string | null;
  records: ExercisePersonalRecords | null;
  recordsLoading: boolean;
  weightUnit: WeightUnit;
  onChangeTrackingType: ((trackingType: TrackingType) => void) | null;
};

/** How to / Records / Charts. Records and charts need a local row. */
export function ExerciseDetailTabs({
  exercise,
  localExerciseId,
  records,
  recordsLoading,
  weightUnit,
  onChangeTrackingType,
}: ExerciseDetailTabsProps) {
  const [tab, setTab] = useState<ExerciseDetailTab>("details");

  return (
    <FadeInView>
      <Tabs
        className="mt-4"
        value={tab}
        onValueChange={(value) => {
          if (isTab(value)) setTab(value);
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="details" className="flex-1">
            <Text>How to</Text>
          </TabsTrigger>
          <TabsTrigger value="records" className="flex-1">
            <Text>Records</Text>
          </TabsTrigger>
          <TabsTrigger value="charts" className="flex-1">
            <Text>Charts</Text>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details">
          <ExerciseHowTo
            exercise={exercise}
            onChangeTrackingType={onChangeTrackingType}
          />
        </TabsContent>

        <TabsContent value="records">
          <ExerciseRecordsPanel
            localExerciseId={localExerciseId}
            records={records}
            isLoading={recordsLoading}
            weightUnit={weightUnit}
          />
        </TabsContent>

        <TabsContent value="charts">
          {localExerciseId ? (
            <View className="border-border bg-surface-sunken mt-2 rounded-lg border p-4">
              <ExerciseProgressChart
                exerciseId={localExerciseId}
                weightUnit={weightUnit}
                isCardio={isDurationTracked(exercise.trackingType)}
              />
            </View>
          ) : (
            <EmptyState message="Save or log this exercise to see progress charts." />
          )}
        </TabsContent>
      </Tabs>
    </FadeInView>
  );
}
