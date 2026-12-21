import { View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

type ExerciseStatProps = {
  label: string;
  value: string;
  accent?: boolean;
};

/** One bordered record tile: a mono label over a numeral. */
export function ExerciseStat({
  label,
  value,
  accent = false,
}: ExerciseStatProps) {
  return (
    <View
      className={cn(
        "bg-card h-[78px] flex-1 justify-between rounded-lg border p-3",
        accent ? "border-primary/30" : "border-border",
      )}
    >
      <Text variant="microLabel" className={cn(accent && "text-primary")}>
        {label}
      </Text>
      <Text variant="numeral" className="text-[22px]" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}
