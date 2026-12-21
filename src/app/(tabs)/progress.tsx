import { useRouter } from "expo-router";
import { format } from "date-fns";
import { Play, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  CustomScreen,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { WeeklyVolumeChart } from "@/features/charts/components/WeeklyVolumeChart";
import { usePersonalRecords } from "@/features/personal-records/hooks/usePersonalRecords";
import { recordHeadline } from "@/features/personal-records/recordHeadline";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { StartWorkoutSheet } from "@/features/workouts/components/StartWorkoutSheet";
import { WorkoutHistoryCalendar } from "@/features/workouts/components/WorkoutHistoryCalendar";
import { WorkoutHistoryRow } from "@/features/workouts/components/WorkoutHistoryRow";
import { useActiveWorkoutQuery } from "@/features/workouts/hooks/useActiveWorkout";
import { useWorkoutHistory } from "@/features/workouts/hooks/useWorkoutHistory";

type ProgressTab = "history" | "trends" | "records";

export default function ProgressScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<ProgressTab>("history");
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  // Only one workout can run; offering templates then would silently reopen
  // the running one instead, so go straight to it.
  const { inProgress } = useActiveWorkoutQuery();

  const {
    selectedDate,
    selectedDateKey,
    setSelectedDate,
    workouts,
    isLoading,
  } = useWorkoutHistory();
  const { weightUnit } = useAppSettings();
  const {
    records,
    isLoading: recordsLoading,
    error: recordsError,
    refetch: refetchRecords,
  } = usePersonalRecords({ enabled: tab === "records" });

  return (
    <CustomScreen scroll>
      <View className="h-11 flex-row items-center justify-between">
        <Text variant="screenTitle">Progress</Text>
        {inProgress ? (
          <Button
            size="sm"
            variant="outline"
            onPress={() =>
              router.navigate({
                pathname: "/workout/active",
                params: { sessionId: inProgress.id },
              })
            }
          >
            <Icon as={Play} className="text-foreground size-4" />
            <Text>Resume</Text>
          </Button>
        ) : (
          <Button size="sm" onPress={() => setStartSheetOpen(true)}>
            <Icon as={Plus} className="text-primary-foreground size-4" />
            <Text>Start workout</Text>
          </Button>
        )}
      </View>

      <View className="mt-4 gap-4">
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as ProgressTab)}
        >
          <TabsList className="w-full">
            <TabsTrigger value="history" className="flex-1">
              <Text>History</Text>
            </TabsTrigger>
            <TabsTrigger value="trends" className="flex-1">
              <Text>Trends</Text>
            </TabsTrigger>
            <TabsTrigger value="records" className="flex-1">
              <Text>Records</Text>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === "history" ? (
          <View className="gap-3">
            <WorkoutHistoryCalendar
              selectedDateKey={selectedDateKey}
              onSelectDate={setSelectedDate}
            />

            <Text variant="sectionLabel">
              {format(selectedDate, "PPP").toUpperCase()}
            </Text>

            {isLoading ? <LoadingState /> : null}

            {!isLoading && workouts.length === 0 ? (
              <EmptyState message="No completed workouts on this date." />
            ) : null}

            {!isLoading
              ? workouts.map((workout) => (
                  <WorkoutHistoryRow
                    key={workout.id}
                    workout={workout}
                    onPress={() =>
                      router.push({
                        pathname: "/workout/[workoutId]",
                        params: { workoutId: workout.id },
                      })
                    }
                  />
                ))
              : null}
          </View>
        ) : null}

        {tab === "trends" ? (
          <View className="border-border bg-surface-sunken rounded-lg border p-4">
            <WeeklyVolumeChart />
          </View>
        ) : null}

        {tab === "records" ? (
          <View>
            {recordsLoading ? (
              <LoadingState />
            ) : recordsError ? (
              <ErrorState
                title="Couldn't load personal records"
                onRetry={() => void refetchRecords()}
              />
            ) : records.length === 0 ? (
              <EmptyState message="Complete a workout to start tracking personal records." />
            ) : (
              records.map((record) => (
                <ListRow
                  key={record.exerciseId}
                  label={record.exerciseName}
                  value={recordHeadline(record, weightUnit).toUpperCase()}
                  onPress={() =>
                    router.push({
                      pathname: "/exercise/[exerciseId]",
                      params: {
                        exerciseId: record.exerciseId,
                        source: "local",
                      },
                    })
                  }
                />
              ))
            )}
          </View>
        ) : null}
      </View>

      <StartWorkoutSheet
        visible={startSheetOpen}
        onClose={() => setStartSheetOpen(false)}
      />
    </CustomScreen>
  );
}
