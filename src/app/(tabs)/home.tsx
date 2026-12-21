import { useRouter, type Href } from "expo-router";
import { Calculator, ChevronRight, Plus, Settings } from "lucide-react-native";
import { View } from "react-native";

import { CustomScreen } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { TemplateShortcuts } from "@/features/templates/components/TemplateShortcuts";
import { useTemplateSummaries } from "@/features/templates/hooks/useWorkoutTemplates";
import { WeeklyProgressCard } from "@/features/workouts/components/WeeklyProgressCard";
import { useStartWorkout } from "@/features/workouts/hooks/useStartWorkout";
import { useToday } from "@/hooks/useToday";

const WEEKDAY_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "long",
  month: "short",
  day: "numeric",
};

export default function HomeScreen() {
  const router = useRouter();
  const { templates, isLoading: templatesLoading } = useTemplateSummaries();
  const { profile } = useProfile();
  const startWorkout = useStartWorkout();

  // useToday rather than `new Date()`, so the date moves on at midnight and on
  // return to the app even when nothing else re-renders this screen.
  const today = useToday()
    .toLocaleDateString(undefined, WEEKDAY_FORMAT)
    .toUpperCase();

  return (
    <CustomScreen scroll contentContainerStyle={{ paddingBottom: 24 }}>
      <View className="flex-row items-center justify-between pb-4">
        <View className="gap-1">
          <Text variant="sectionLabel">{today}</Text>
          <Text className="text-[21px] font-bold tracking-tight">
            {profile ? `Hi ${profile.displayName}` : "Today"}
          </Text>
        </View>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 size-11"
          accessibilityLabel="Settings"
          onPress={() => router.push("/settings" as Href)}
        >
          <Icon as={Settings} className="text-text-3 size-5" />
        </Button>
      </View>

      <WeeklyProgressCard />

      <Button
        size="lg"
        className="mt-3.5 h-14"
        onPress={() => startWorkout({ kind: "empty" })}
      >
        <Icon as={Plus} className="text-primary-foreground size-5" />
        <Text className="text-[16px]">Start empty workout</Text>
      </Button>

      <View className="mt-5">
        <View className="h-6 flex-row items-center justify-between">
          <Text variant="sectionLabel">TEMPLATES</Text>
          {templates.length > 0 ? (
            <Button
              variant="ghost"
              className="-mr-2.5 h-6 px-2.5 py-0"
              onPress={() => router.push("/saved" as Href)}
            >
              <Text className="text-text-3 text-xs font-semibold">See all</Text>
            </Button>
          ) : null}
        </View>

        <TemplateShortcuts
          templates={templates}
          isLoading={templatesLoading}
          onOpen={(template) =>
            router.push({
              pathname: "/workout/template/[templateId]",
              params: { templateId: template.id },
            })
          }
          onStart={(template) =>
            startWorkout({
              kind: "template",
              templateId: template.id,
              name: template.name,
            })
          }
        />
      </View>

      {/* One utility row; it does not warrant a section header of its own. */}
      <Button
        variant="outline"
        className="border-border bg-surface-inset mt-3.5 h-12 flex-row justify-start gap-3 px-3.5"
        onPress={() => router.push("/tools/plate-calculator" as Href)}
      >
        <Icon as={Calculator} className="text-text-3 size-[18px]" />
        <Text className="flex-1 text-sm font-medium">Plate calculator</Text>
        <Icon as={ChevronRight} className="text-text-4 size-4" />
      </Button>
    </CustomScreen>
  );
}
