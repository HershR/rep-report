import { Pressable, View } from "react-native";

import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string | number> = {
  label: string;
  value: T;
};

type SegmentedProps<T extends string | number> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

/** A compact pill toggle that fits on the trailing side of a list row. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  return (
    <View className="border-border bg-surface-inset flex-row rounded-full border p-0.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            role="button"
            accessibilityState={{ selected }}
            hitSlop={4}
            onPress={() => onChange(option.value)}
            className={cn(
              "h-9 min-w-11 items-center justify-center rounded-full px-3",
              selected && "bg-surface-raised",
            )}
          >
            <Text
              className={cn(
                "text-[13px] font-semibold",
                selected ? "text-foreground" : "text-text-3",
              )}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
