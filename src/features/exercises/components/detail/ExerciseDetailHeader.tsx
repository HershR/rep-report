import { Bookmark, ChevronLeft } from "lucide-react-native";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

type ExerciseDetailHeaderProps = {
  onBack: () => void;
  /** Null hides the bookmark (nothing loaded yet, or a custom exercise). */
  bookmark: {
    isSaved: boolean;
    disabled: boolean;
    onToggle: () => void;
  } | null;
};

/** Back button and, for a WGER exercise, the save bookmark. */
export function ExerciseDetailHeader({
  onBack,
  bookmark,
}: ExerciseDetailHeaderProps) {
  return (
    <View className="-mx-2 -mt-1 flex-row items-center justify-between">
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        accessibilityLabel="Back"
        onPress={onBack}
      >
        <Icon as={ChevronLeft} className="text-foreground size-5" />
      </Button>
      {bookmark ? (
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "size-11 rounded-full",
            bookmark.isSaved && "bg-primary/10",
          )}
          disabled={bookmark.disabled}
          accessibilityLabel={
            bookmark.isSaved ? "Remove from saved" : "Save exercise"
          }
          onPress={bookmark.onToggle}
        >
          <Icon
            as={Bookmark}
            className={bookmark.isSaved ? "text-primary" : "text-text-3"}
            fill={bookmark.isSaved ? "currentColor" : "none"}
          />
        </Button>
      ) : null}
    </View>
  );
}
