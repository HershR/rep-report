import { View } from "react-native";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import type { SavedTab } from "@/features/exercises/utils/savedRows";

type SavedTabsHeaderProps = {
  tab: SavedTab;
  onChangeTab: (tab: SavedTab) => void;
  /** Undefined until the list has loaded. */
  exerciseCount: number | undefined;
  templateCount: number | undefined;
};

function isSavedTab(value: string): value is SavedTab {
  return value === "exercises" || value === "templates";
}

function TabLabel({
  label,
  count,
}: {
  label: string;
  count: number | undefined;
}) {
  return (
    <>
      <Text>{label}</Text>
      {count !== undefined ? (
        <Text variant="meta" className="text-text-3">
          {count}
        </Text>
      ) : null}
    </>
  );
}

/** The Saved title and its Exercises / Templates switch, with counts. */
export function SavedTabsHeader({
  tab,
  onChangeTab,
  exerciseCount,
  templateCount,
}: SavedTabsHeaderProps) {
  return (
    <View className="mb-3 gap-3">
      <Text variant="screenTitle" className="h-9">
        Saved
      </Text>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (isSavedTab(value)) onChangeTab(value);
        }}
      >
        <TabsList className="w-full">
          <TabsTrigger value="exercises" className="flex-1">
            <TabLabel label="Exercises" count={exerciseCount} />
          </TabsTrigger>
          <TabsTrigger value="templates" className="flex-1">
            <TabLabel label="Templates" count={templateCount} />
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </View>
  );
}
