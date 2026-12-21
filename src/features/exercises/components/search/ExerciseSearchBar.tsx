import { Search, X } from "lucide-react-native";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";

type ExerciseSearchBarProps = {
  value: string;
  onChangeText: (value: string) => void;
};

/** The search field, with a clear button once something is typed. */
export function ExerciseSearchBar({
  value,
  onChangeText,
}: ExerciseSearchBarProps) {
  return (
    <View className="border-input bg-surface-raised mt-3.5 h-12 flex-row items-center gap-2.5 rounded-md border px-3.5">
      <Icon as={Search} className="text-text-4 size-[18px]" />
      <Input
        className="h-12 flex-1 border-0 bg-transparent px-0"
        value={value}
        onChangeText={onChangeText}
        placeholder="Search exercises"
      />
      {value ? (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 size-11"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText("")}
        >
          <View className="bg-border-strong size-5 items-center justify-center rounded-full">
            <Icon as={X} className="text-text-2 size-3" />
          </View>
        </Button>
      ) : null}
    </View>
  );
}
