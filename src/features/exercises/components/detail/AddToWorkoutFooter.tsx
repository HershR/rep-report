import { Plus } from "lucide-react-native";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

type AddToWorkoutFooterProps = {
  hasActiveWorkout: boolean;
  disabled: boolean;
  loading: boolean;
  onPress: () => void;
};

/** The exercise screen's sticky "Add to workout" / "Start workout with this". */
export function AddToWorkoutFooter({
  hasActiveWorkout,
  disabled,
  loading,
  onPress,
}: AddToWorkoutFooterProps) {
  return (
    <View className="border-border bg-surface-sunken border-t px-4 pt-3.5 pb-5">
      <Button size="lg" disabled={disabled} loading={loading} onPress={onPress}>
        <Icon as={Plus} className="text-primary-foreground size-[18px]" />
        <Text>
          {hasActiveWorkout ? "Add to workout" : "Start workout with this"}
        </Text>
      </Button>
    </View>
  );
}
