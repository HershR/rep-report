import { Play } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { Button } from "@/components/ui/button";
import { FadeInView } from "@/components/ui/fade-in-view";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import type { WorkoutTemplateSummary } from "@/features/templates/types";
import { summarizeTemplate } from "@/features/templates/utils/summarizeTemplate";
import { templateMarker } from "@/features/templates/utils/templateMarker";

/** How many templates Home shows; "See all" opens the rest in Saved. */
export const TEMPLATE_SHORTCUT_COUNT = 3;

type TemplateShortcutsProps = {
  templates: WorkoutTemplateSummary[];
  isLoading: boolean;
  onOpen: (template: WorkoutTemplateSummary) => void;
  onStart: (template: WorkoutTemplateSummary) => void;
};

/** Home's first few templates, each opening its editor or starting it. */
export function TemplateShortcuts({
  templates,
  isLoading,
  onOpen,
  onStart,
}: TemplateShortcutsProps) {
  if (isLoading) {
    return (
      <View className="mt-2.5 gap-2">
        <Skeleton className="h-[58px] w-full rounded-lg" />
        <Skeleton className="h-[58px] w-full rounded-lg" />
      </View>
    );
  }

  if (templates.length === 0) {
    return (
      <FadeInView>
        <Text className="text-text-3 mt-2.5 text-sm">
          No templates yet. Create one in the Saved tab.
        </Text>
      </FadeInView>
    );
  }

  return (
    <FadeInView>
      <View className="mt-2.5 gap-2">
        {templates.slice(0, TEMPLATE_SHORTCUT_COUNT).map((template, index) => (
          // Two sibling targets rather than a button nested in a button: a
          // screen reader treats a pressable row as one element, which would
          // make the inner Start unreachable.
          <View
            key={template.id}
            className="border-border bg-card h-[58px] flex-row items-center rounded-md border pr-2"
          >
            <Pressable
              role="button"
              accessibilityLabel={`Open ${template.name} template`}
              className="flex-1 flex-row items-center gap-3 self-stretch pl-3.5 active:opacity-80"
              onPress={() => onOpen(template)}
            >
              <View className="bg-surface-raised size-9 items-center justify-center rounded-md">
                <Text variant="meta" className="text-text-2">
                  {templateMarker(index)}
                </Text>
              </View>
              <View className="flex-1 gap-1">
                <Text variant="itemTitle" numberOfLines={1}>
                  {template.name}
                </Text>
                <Text variant="microLabel">{summarizeTemplate(template)}</Text>
              </View>
            </Pressable>
            <Button
              size="sm"
              variant="secondary"
              className="ml-2"
              accessibilityLabel={`Start ${template.name}`}
              onPress={() => onStart(template)}
            >
              <Icon as={Play} className="text-primary size-4" />
              <Text>Start</Text>
            </Button>
          </View>
        ))}
      </View>
    </FadeInView>
  );
}
