import { useEffect, useRef } from "react";
import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Check, Trash2 } from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { DistanceUnit, WeightUnit } from "@/db/schema";
import { useUnitTextInput } from "@/features/workouts/hooks/useUnitTextInput";
import type {
  SetValuesPatch,
  WorkoutSessionSet,
} from "@/features/workouts/types";
import {
  formatDurationInput,
  parseDurationText,
  secondsToDurationDisplay,
} from "@/features/workouts/utils/durationInput";
import type { SetEntryField } from "@/features/workouts/utils/setEntry";
import { distanceToText, resolveDistanceText, weightToText } from "@/lib/units";

/** Digits share one advance width, so values line up down the column. */
const TABULAR = { fontVariant: ["tabular-nums" as const] };

type WorkoutSetRowProps = {
  index: number;
  workoutSet: WorkoutSessionSet;
  isCardio: boolean;
  /** First not-yet-completed set in the session - the one you are on. */
  isCurrent?: boolean;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  /** Strength sets open the keypad sheet instead of editing inline. */
  onEditValue: (setId: string, field: SetEntryField) => void;
  /** Inline (cardio) field edits: values only. */
  onEditValues: (setId: string, values: SetValuesPatch) => void;
  onToggleCompleted: (setId: string, isCompleted: boolean) => void;
  onDelete: (setId: string) => void;
};

function toText(value: number | null): string {
  return value === null ? "" : String(value);
}

export function WorkoutSetRow({
  index,
  workoutSet,
  isCardio,
  isCurrent = false,
  weightUnit,
  distanceUnit,
  onEditValue,
  onEditValues,
  onToggleCompleted,
  onDelete,
}: WorkoutSetRowProps) {
  const isCompleted = workoutSet.isCompleted === 1;
  const fieldBoxClass = isCompleted
    ? "border-border bg-primary/10"
    : isCurrent
      ? "border-primary bg-surface-raised"
      : "border-border bg-surface-inset";
  const fieldTextClass = isCompleted
    ? "text-value-logged"
    : isCurrent
      ? "text-foreground"
      : "text-value-planned";

  const reducedMotion = useReducedMotion();
  const completeButtonScale = useSharedValue(1);
  const wasCompletedRef = useRef(isCompleted);

  useEffect(() => {
    // Pop only on the incomplete → complete transition, never on mount or when un-marking.
    if (isCompleted && !wasCompletedRef.current) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (!reducedMotion) {
        completeButtonScale.value = withSequence(
          withTiming(1.06, { duration: 80 }),
          withTiming(1, { duration: 100 }),
        );
      }
    }
    wasCompletedRef.current = isCompleted;
  }, [isCompleted, reducedMotion, completeButtonScale]);

  const completeButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: completeButtonScale.value }],
  }));

  // Committed while typing too, so Finish or Save with the field still
  // focused keeps what was typed; resolved against the value at focus, so
  // unit conversion never drifts it.
  const duration = useUnitTextInput({
    value: workoutSet.durationSeconds,
    toText: secondsToDurationDisplay,
    parse: parseDurationText,
    formatText: formatDurationInput,
    commitWhileTyping: true,
    onCommit: (value) =>
      onEditValues(workoutSet.id, { durationSeconds: value }),
  });
  const distance = useUnitTextInput({
    value: workoutSet.distance,
    toText: (km) => distanceToText(km, distanceUnit),
    parse: (text, snapshot) =>
      resolveDistanceText(text, distanceUnit, [snapshot]),
    commitWhileTyping: true,
    onCommit: (value) => onEditValues(workoutSet.id, { distance: value }),
  });

  return (
    <View
      className={cn("h-[52px] flex-row items-center gap-2 rounded-md px-2")}
    >
      <View
        className={cn(
          "size-6 items-center justify-center rounded-full border-2",
          isCompleted
            ? "border-primary bg-primary"
            : isCurrent
              ? "border-primary bg-transparent"
              : "border-border-strong bg-transparent",
        )}
      >
        <Text
          className={cn(
            "font-mono-semibold text-[10px]",
            isCompleted
              ? "text-primary-foreground"
              : isCurrent
                ? "text-primary"
                : "text-text-4",
          )}
        >
          {index + 1}
        </Text>
      </View>

      {isCardio ? (
        <>
          <Input
            className={cn(
              "h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]",
              fieldBoxClass,
              fieldTextClass,
            )}
            style={TABULAR}
            accessibilityLabel={`Set ${index + 1} time`}
            keyboardType="number-pad"
            {...duration}
          />
          <Input
            className={cn(
              "h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]",
              fieldBoxClass,
              fieldTextClass,
            )}
            style={TABULAR}
            accessibilityLabel={`Set ${index + 1} distance`}
            keyboardType="decimal-pad"
            {...distance}
          />
        </>
      ) : (
        <>
          <Pressable
            role="button"
            accessibilityLabel="Edit reps"
            onPress={() => onEditValue(workoutSet.id, "reps")}
            className={cn(
              "h-11 flex-1 items-center justify-center rounded-md border px-2",
              fieldBoxClass,
            )}
          >
            <Text
              style={TABULAR}
              className={cn("font-mono-semibold text-[17px]", fieldTextClass)}
            >
              {toText(workoutSet.reps)}
            </Text>
          </Pressable>
          <Pressable
            role="button"
            accessibilityLabel="Edit weight"
            onPress={() => onEditValue(workoutSet.id, "weight")}
            className={cn(
              "h-11 flex-1 items-center justify-center rounded-md border px-2",
              fieldBoxClass,
            )}
          >
            <Text
              style={TABULAR}
              className={cn("font-mono-semibold text-[17px]", fieldTextClass)}
            >
              {weightToText(workoutSet.weight, weightUnit)}
            </Text>
          </Pressable>
        </>
      )}

      <Animated.View style={completeButtonAnimatedStyle}>
        <Button
          variant={isCompleted ? "default" : "outline"}
          size="icon"
          className={cn(
            "size-11",
            isCurrent && !isCompleted && "border-primary/40",
          )}
          accessibilityLabel={`Set ${index + 1} done`}
          accessibilityState={{ checked: isCompleted }}
          onPress={() => onToggleCompleted(workoutSet.id, !isCompleted)}
        >
          <Icon
            as={Check}
            className={cn(
              "size-5",
              isCompleted
                ? "text-primary-foreground"
                : isCurrent
                  ? "text-primary/70"
                  : "text-text-4",
            )}
          />
        </Button>
      </Animated.View>

      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        accessibilityLabel={`Delete set ${index + 1}`}
        onPress={() => onDelete(workoutSet.id)}
      >
        <Icon as={Trash2} className="text-text-4 size-4" />
      </Button>
    </View>
  );
}
