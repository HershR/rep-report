import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { format } from "date-fns";
import { useState } from "react";
import { Controller, type Control } from "react-hook-form";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { useUnitTextInput } from "@/features/workouts/hooks/useUnitTextInput";
import type { WorkoutDetailFormValues } from "@/features/workouts/types";
import { parseDecimal } from "@/lib/units";

type TimeOfDay = { hours: number; minutes: number };

type WorkoutDetailsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  control: Control<WorkoutDetailFormValues>;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  /** The end-before-start error, shown under the end time. */
  timeError: string | undefined;
  onChangeDay: (day: Date) => void;
  onChangeStartTime: (time: TimeOfDay) => void;
  onChangeEndTime: (time: TimeOfDay) => void;
  onChangeTotalMinutes: (minutes: number) => void;
  isBusy: boolean;
  onRepeat: () => void;
  onDelete: () => void;
};

type Picker = "date" | "start" | "end" | null;

function timeOf(date: Date): TimeOfDay {
  return { hours: date.getHours(), minutes: date.getMinutes() };
}

/** A past workout's name, notes and times, plus its workout-level actions. */
export function WorkoutDetailsSheet({
  open,
  onOpenChange,
  control,
  startedAt,
  completedAt,
  durationSeconds,
  timeError,
  onChangeDay,
  onChangeStartTime,
  onChangeEndTime,
  onChangeTotalMinutes,
  isBusy,
  onRepeat,
  onDelete,
}: WorkoutDetailsSheetProps) {
  const [picker, setPicker] = useState<Picker>(null);
  const startDate = new Date(startedAt);
  const endDate = completedAt ? new Date(completedAt) : null;

  // Total drives the end: completedAt = startedAt + total.
  const totalMinutes = useUnitTextInput({
    value: Math.round(durationSeconds / 60),
    toText: (minutes) => (minutes === null ? "" : String(minutes)),
    // A cleared field leaves the times alone.
    parse: (text, snapshot) => {
      const minutes = parseDecimal(text);
      return minutes === null ? snapshot : Math.round(minutes);
    },
    formatText: (text) => text.replace(/\D/g, "").slice(0, 4),
    // Commits while typing: closing the sheet doesn't blur the field
    // (number-pad has no return key), so the end-edit event may never come.
    // It only edits the draft.
    onCommit: (minutes) => {
      if (minutes !== null) onChangeTotalMinutes(minutes);
    },
  });

  const onPicked = (event: DateTimePickerEvent, selected?: Date) => {
    const which = picker;
    setPicker(null);
    if (event.type === "dismissed" || !selected) return;
    if (which === "date") onChangeDay(selected);
    else if (which === "start") onChangeStartTime(timeOf(selected));
    else if (which === "end") onChangeEndTime(timeOf(selected));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Workout details</SheetTitle>
        </SheetHeader>

        <View className="gap-4">
          <View className="gap-2">
            <Label>Name</Label>
            <Controller
              control={control}
              name="name"
              render={({ field: { value, onChange } }) => (
                <Input
                  value={value}
                  onChangeText={onChange}
                  placeholder="Workout"
                />
              )}
            />
          </View>

          <View className="gap-2">
            <Label>Notes</Label>
            <Controller
              control={control}
              name="notes"
              render={({ field: { value, onChange } }) => (
                <Textarea
                  value={value}
                  onChangeText={onChange}
                  placeholder="Workout notes"
                  placeholderClassName="text-muted-foreground/50"
                />
              )}
            />
          </View>

          <View className="flex-row items-center justify-between">
            <Text variant="body" className="text-text-3">
              Date
            </Text>
            <Button
              variant="outline"
              size="sm"
              disabled={!endDate}
              onPress={() => setPicker("date")}
            >
              <Text>{endDate ? format(endDate, "PPP") : "Set date"}</Text>
            </Button>
          </View>

          <View className="flex-row items-center justify-between">
            <Text variant="body" className="text-text-3">
              Start time
            </Text>
            <Button
              variant="outline"
              size="sm"
              onPress={() => setPicker("start")}
            >
              <Text>{format(startDate, "p")}</Text>
            </Button>
          </View>

          <View className="gap-1.5">
            <View className="flex-row items-center justify-between">
              <Text variant="body" className="text-text-3">
                End time
              </Text>
              <Button
                variant="outline"
                size="sm"
                disabled={!endDate}
                onPress={() => setPicker("end")}
              >
                <Text>{endDate ? format(endDate, "p") : "Set end"}</Text>
              </Button>
            </View>
            {timeError ? (
              <Text
                variant="body"
                className="text-destructive text-right text-sm"
              >
                {timeError}
              </Text>
            ) : null}
          </View>

          <View className="gap-1.5">
            <Label>Total workout time (minutes)</Label>
            <Input
              keyboardType="number-pad"
              placeholder="0"
              {...totalMinutes}
            />
          </View>

          {picker === "date" && endDate ? (
            <DateTimePicker mode="date" value={endDate} onChange={onPicked} />
          ) : null}
          {picker === "start" ? (
            <DateTimePicker mode="time" value={startDate} onChange={onPicked} />
          ) : null}
          {picker === "end" && endDate ? (
            <DateTimePicker mode="time" value={endDate} onChange={onPicked} />
          ) : null}

          <Separator className="my-1" />

          <Button variant="outline" loading={isBusy} onPress={onRepeat}>
            <Text>Repeat workout</Text>
          </Button>
          <Button variant="ghost" onPress={onDelete}>
            <Text className="text-destructive">Delete workout</Text>
          </Button>
        </View>
      </SheetContent>
    </Sheet>
  );
}
