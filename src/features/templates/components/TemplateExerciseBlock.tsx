import { useRouter } from "expo-router";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { TemplateSetRow } from "@/features/templates/components/TemplateSetRow";
import { isDurationTracked } from "@/features/exercises/tracking";
import type {
  TemplateEditorSet,
  TemplateSetTextField,
} from "@/features/templates/utils/templateEditorForm";
import type { TrackingType } from "@/db/schema";

type TemplateExerciseBlockProps = {
  exerciseId: string;
  exerciseName: string;
  trackingType: TrackingType;
  sets: TemplateEditorSet[];
  onAddSet: () => void;
  onDeleteExercise: () => void;
  onDeleteSet: (setId: string) => void;
  onUpdateSet: (
    setId: string,
    field: TemplateSetTextField,
    value: string,
  ) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
};

export function TemplateExerciseBlock({
  exerciseId,
  exerciseName,
  trackingType,
  sets,
  onAddSet,
  onDeleteExercise,
  onDeleteSet,
  onUpdateSet,
  onMoveUp,
  onMoveDown,
  canMoveUp = false,
  canMoveDown = false,
}: TemplateExerciseBlockProps) {
  const router = useRouter();
  const { distanceUnit, weightUnit } = useAppSettings();
  const showDuration = isDurationTracked(trackingType);

  const firstColumnLabel = showDuration ? "TIME" : "REPS";
  const secondColumnLabel = showDuration
    ? `DIST (${distanceUnit.toUpperCase()})`
    : `WEIGHT (${weightUnit.toUpperCase()})`;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Pressable
          className="flex-1 active:opacity-70"
          onPress={() =>
            router.push({
              pathname: "/exercise/[exerciseId]",
              params: { exerciseId, source: "local" },
            })
          }
        >
          <Text variant="cardTitle" className="text-foreground">
            {exerciseName}
          </Text>
        </Pressable>
        <View className="flex-row items-center">
          {onMoveUp ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              accessibilityLabel={`Move ${exerciseName} up`}
              disabled={!canMoveUp}
              onPress={onMoveUp}
            >
              <Icon as={ChevronUp} className="text-text-3 size-4" />
            </Button>
          ) : null}
          {onMoveDown ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              accessibilityLabel={`Move ${exerciseName} down`}
              disabled={!canMoveDown}
              onPress={onMoveDown}
            >
              <Icon as={ChevronDown} className="text-text-3 size-4" />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            accessibilityLabel={`Remove ${exerciseName}`}
            onPress={onDeleteExercise}
          >
            <Icon as={Trash2} className="text-text-3 size-4" />
          </Button>
        </View>
      </View>

      {sets.length > 0 ? (
        <>
          <View className="flex-row items-center gap-2">
            <View className="w-6" />
            <Text variant="microLabel" className="flex-1 text-center">
              {firstColumnLabel}
            </Text>
            <Text variant="microLabel" className="flex-1 text-center">
              {secondColumnLabel}
            </Text>
            <View className="w-11" />
          </View>
          <Separator />
        </>
      ) : null}

      {sets.map((set, index) => (
        <TemplateSetRow
          key={set.id}
          index={index}
          set={set}
          isCardio={showDuration}
          weightUnit={weightUnit}
          distanceUnit={distanceUnit}
          onDelete={() => onDeleteSet(set.id)}
          onChange={(field, value) => onUpdateSet(set.id, field, value)}
        />
      ))}

      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 self-start"
        onPress={onAddSet}
      >
        <Icon as={Plus} className="text-primary size-4" />
        <Text className="text-primary">Add set</Text>
      </Button>
    </View>
  );
}
