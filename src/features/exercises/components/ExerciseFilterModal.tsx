import { ScrollView, View } from "react-native";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ChoiceChip } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import type {
  ExerciseSearchState,
  SearchFilterKind,
} from "@/features/exercises/searchFilters";
import type { ExerciseFilterOption } from "@/features/exercises/types";

type ExerciseFilterModalProps = {
  visible: boolean;
  onClose: () => void;
  options: Readonly<Record<SearchFilterKind, readonly ExerciseFilterOption[]>>;
  selected: Pick<ExerciseSearchState, SearchFilterKind>;
  onToggle: (filter: SearchFilterKind, id: number) => void;
  onClearAll: () => void;
};

const SECTIONS: readonly { filter: SearchFilterKind; title: string }[] = [
  { filter: "categoryIds", title: "Categories" },
  { filter: "equipmentIds", title: "Equipment" },
  { filter: "muscleIds", title: "Muscles" },
];

function FilterSection({
  value,
  title,
  options,
  selectedIds,
  onToggle,
}: {
  value: string;
  title: string;
  options: readonly ExerciseFilterOption[];
  selectedIds: readonly number[];
  onToggle: (id: number) => void;
}) {
  if (options.length === 0) return null;

  return (
    <AccordionItem value={value}>
      <AccordionTrigger>{title}</AccordionTrigger>
      <AccordionContent>
        <View className="flex-row flex-wrap gap-2">
          {options.map((option) => (
            <ChoiceChip
              key={option.id}
              label={option.name}
              selected={selectedIds.includes(option.id)}
              onPress={() => onToggle(option.id)}
            />
          ))}
        </View>
      </AccordionContent>
    </AccordionItem>
  );
}

export function ExerciseFilterModal({
  visible,
  onClose,
  options,
  selected,
  onToggle,
  onClearAll,
}: ExerciseFilterModalProps) {
  return (
    <Sheet
      open={visible}
      onOpenChange={(open) => (!open ? onClose() : undefined)}
    >
      <SheetContent>
        <SheetHeader className="flex-row items-center justify-between">
          <SheetTitle>Filters</SheetTitle>
          <Button variant="ghost" size="sm" onPress={onClearAll}>
            <Text>Clear</Text>
          </Button>
        </SheetHeader>

        <ScrollView className="gap-4">
          <Accordion
            type="multiple"
            collapsible
            defaultValue={SECTIONS.map((section) => section.filter)}
          >
            {SECTIONS.map(({ filter, title }) => (
              <FilterSection
                key={filter}
                value={filter}
                title={title}
                options={options[filter]}
                selectedIds={selected[filter]}
                onToggle={(id) => onToggle(filter, id)}
              />
            ))}
          </Accordion>
        </ScrollView>

        <SheetFooter>
          <Button onPress={onClose}>
            <Text>Done</Text>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
