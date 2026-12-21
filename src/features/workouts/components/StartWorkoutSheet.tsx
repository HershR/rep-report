import { ChevronRight, Plus } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";

import { LoadingState } from "@/components/common";
import { Icon } from "@/components/ui/icon";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useTemplateSummaries } from "@/features/templates/hooks/useWorkoutTemplates";
import { summarizeTemplate } from "@/features/templates/utils/summarizeTemplate";
import {
  useStartWorkout,
  type StartWorkoutChoice,
} from "@/features/workouts/hooks/useStartWorkout";

type StartWorkoutSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/** Pick how to start a workout: empty, or from one of the user's templates. */
export function StartWorkoutSheet({
  visible,
  onClose,
}: StartWorkoutSheetProps) {
  const { templates, isLoading } = useTemplateSummaries();
  const startWorkout = useStartWorkout();

  const start = (choice: StartWorkoutChoice) => {
    onClose();
    startWorkout(choice);
  };

  return (
    <Sheet
      open={visible}
      onOpenChange={(open) => (!open ? onClose() : undefined)}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Start a workout</SheetTitle>
        </SheetHeader>

        <Pressable
          role="button"
          className="border-separator h-14 flex-row items-center gap-3 border-b active:opacity-80"
          onPress={() => start({ kind: "empty" })}
        >
          <Icon as={Plus} className="text-primary size-5" />
          <Text variant="itemTitle" className="flex-1">
            Empty workout
          </Text>
          <Icon as={ChevronRight} className="text-text-4 size-4" />
        </Pressable>

        <Text variant="sectionLabel" className="mt-5">
          FROM A TEMPLATE
        </Text>

        {isLoading ? (
          <LoadingState className="mt-2" />
        ) : templates.length === 0 ? (
          <Text className="text-text-3 mt-2.5 text-sm">
            No templates yet. Create one in the Saved tab.
          </Text>
        ) : (
          // Capped so a long template list scrolls inside the sheet instead of
          // pushing it off screen.
          <ScrollView className="mt-1 max-h-80">
            {templates.map((template) => (
              <Pressable
                key={template.id}
                role="button"
                accessibilityLabel={`Start ${template.name}`}
                className="border-separator h-14 flex-row items-center gap-3 border-b active:opacity-80"
                onPress={() =>
                  start({
                    kind: "template",
                    templateId: template.id,
                    name: template.name,
                  })
                }
              >
                <View className="flex-1 gap-1">
                  <Text variant="itemTitle" numberOfLines={1}>
                    {template.name}
                  </Text>
                  <Text variant="microLabel">
                    {summarizeTemplate(template)}
                  </Text>
                </View>
                <Icon as={ChevronRight} className="text-text-4 size-4" />
              </Pressable>
            ))}
          </ScrollView>
        )}
      </SheetContent>
    </Sheet>
  );
}
