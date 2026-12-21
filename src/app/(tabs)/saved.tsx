import { useRouter, type Href } from "expo-router";
import { View } from "react-native";
import { Plus } from "lucide-react-native";
import { FlashList } from "@shopify/flash-list";

import { CustomScreen } from "@/components/common";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { SavedRowItem } from "@/features/exercises/components/saved/SavedRowItem";
import { SavedTabsHeader } from "@/features/exercises/components/saved/SavedTabsHeader";
import { useSavedLists } from "@/features/exercises/hooks/useSavedLists";

export default function SavedScreen() {
  const router = useRouter();
  const saved = useSavedLists();
  const isTemplates = saved.tab === "templates";

  return (
    <CustomScreen>
      <SavedTabsHeader
        tab={saved.tab}
        onChangeTab={saved.setTab}
        exerciseCount={saved.exerciseCount}
        templateCount={saved.templateCount}
      />

      <FlashList
        data={saved.rows}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        style={{ flex: 1 }}
        ItemSeparatorComponent={() =>
          isTemplates ? <View style={{ height: 10 }} /> : null
        }
        ListHeaderComponent={
          <Button
            variant="outline"
            className="border-border-strong mb-3 h-[50px] border-dashed bg-transparent"
            onPress={() =>
              router.push(
                (isTemplates
                  ? "/workout/template/new"
                  : "/exercise/new") as Href,
              )
            }
          >
            <Icon as={Plus} className="text-primary size-4" />
            <Text className="text-primary">
              {isTemplates ? "New template" : "New exercise"}
            </Text>
          </Button>
        }
        renderItem={({ item, index }) => (
          <SavedRowItem
            row={item}
            index={index}
            onOpenExercise={(exercise) =>
              router.push({
                pathname: "/exercise/[exerciseId]",
                params: { exerciseId: exercise.id, source: "local" },
              })
            }
            onRemoveExercise={saved.askToRemoveExercise}
            onOpenTemplate={(template) =>
              router.push({
                pathname: "/workout/template/[templateId]",
                params: { templateId: template.id },
              } as unknown as Href)
            }
            onDeleteTemplate={saved.askToDeleteTemplate}
          />
        )}
      />

      <ConfirmDialog
        open={Boolean(saved.exerciseToRemove)}
        onOpenChange={(open) => !open && saved.cancelRemoveExercise()}
        title="Remove from favorites?"
        description={
          saved.exerciseToRemove
            ? `${saved.exerciseToRemove.name} will be removed from favorites.`
            : "This exercise will be removed from favorites."
        }
        confirmLabel="Remove"
        destructive
        onConfirm={saved.confirmRemoveExercise}
      />

      <ConfirmDialog
        open={Boolean(saved.templateToDelete)}
        onOpenChange={(open) => !open && saved.cancelDeleteTemplate()}
        title="Delete template?"
        description={
          saved.templateToDelete
            ? `${saved.templateToDelete.name} will be permanently removed.`
            : "This template will be permanently removed."
        }
        confirmLabel="Delete"
        destructive
        onConfirm={saved.confirmDeleteTemplate}
      />
    </CustomScreen>
  );
}
