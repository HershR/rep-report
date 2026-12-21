import { View } from "react-native";
import { Trash2 } from "lucide-react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useAppSettings } from "@/features/settings/hooks/useAppSettings";
import { useUnitTextInput } from "@/features/workouts/hooks/useUnitTextInput";
import {
  formatDurationInput,
  parseDurationText,
  secondsToDurationDisplay,
} from "@/features/workouts/utils/durationInput";
import {
  distanceToText,
  parseDecimal,
  resolveDistanceText,
  resolveWeightText,
  weightToText,
} from "@/lib/units";

type TemplateSetRowProps = {
  index: number;
  repsText: string;
  /** Canonical kg as text, as the editor form holds it. */
  weightText: string;
  /** Seconds as text. */
  durationText: string;
  /** Canonical km as text. */
  distanceText: string;
  isCardio: boolean;
  onChangeReps: (value: string) => void;
  onChangeWeight: (value: string) => void;
  onChangeDuration: (value: string) => void;
  onChangeDistance: (value: string) => void;
  onDelete: () => void;
};

/** The form keeps numbers as text; empty means "no target". */
function toFormText(value: number | null): string {
  return value === null ? "" : String(value);
}

export function TemplateSetRow({
  index,
  repsText,
  weightText,
  durationText,
  distanceText,
  isCardio,
  onChangeReps,
  onChangeWeight,
  onChangeDuration,
  onChangeDistance,
  onDelete,
}: TemplateSetRowProps) {
  const { distanceUnit, weightUnit } = useAppSettings();

  // Each field resolves against the value it had when focused, so retyping a
  // converted weight can't drift it, and commits while typing so Save with a
  // field still focused keeps what was typed.
  const duration = useUnitTextInput({
    value: parseDecimal(durationText),
    toText: secondsToDurationDisplay,
    parse: parseDurationText,
    formatText: formatDurationInput,
    commitWhileTyping: true,
    onCommit: (seconds) => onChangeDuration(toFormText(seconds)),
  });
  const distance = useUnitTextInput({
    value: parseDecimal(distanceText),
    toText: (km) => distanceToText(km, distanceUnit),
    parse: (text, snapshot) =>
      resolveDistanceText(text, distanceUnit, [snapshot]),
    commitWhileTyping: true,
    onCommit: (km) => onChangeDistance(toFormText(km)),
  });
  const weight = useUnitTextInput({
    value: parseDecimal(weightText),
    toText: (kg) => weightToText(kg, weightUnit),
    parse: (text, snapshot) => resolveWeightText(text, weightUnit, [snapshot]),
    commitWhileTyping: true,
    onCommit: (kg) => onChangeWeight(toFormText(kg)),
  });

  return (
    <View className="flex-row items-center gap-2 py-1.5">
      <View className="border-border-strong size-6 items-center justify-center rounded-full border-2">
        <Text className="text-text-4 font-mono-semibold text-[10px]">
          {index + 1}
        </Text>
      </View>

      {isCardio ? (
        <>
          <Input
            className="h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]"
            keyboardType="number-pad"
            placeholder="00:00:00"
            {...duration}
          />
          <Input
            className="h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]"
            keyboardType="decimal-pad"
            {...distance}
          />
        </>
      ) : (
        <>
          <Input
            className="h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]"
            value={repsText}
            // Reps are whole numbers: keep only digits.
            onChangeText={(text) => onChangeReps(text.replace(/\D/g, ""))}
            keyboardType="number-pad"
          />
          <Input
            className="h-11 flex-1 px-2 text-center font-mono-semibold text-[17px]"
            keyboardType="decimal-pad"
            {...weight}
          />
        </>
      )}

      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        accessibilityLabel={`Delete set ${index + 1}`}
        onPress={onDelete}
      >
        <Icon as={Trash2} className="text-text-4 size-4" />
      </Button>
    </View>
  );
}
