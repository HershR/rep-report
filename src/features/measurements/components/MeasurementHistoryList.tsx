import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { EmptyState, ErrorState } from "@/components/common";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";

export type MeasurementHistoryRow = {
  id: string;
  dateText: string;
  valueText: string;
};

type MeasurementHistoryListProps = {
  isLoading: boolean;
  error: unknown;
  /** Newest first. */
  rows: MeasurementHistoryRow[];
  emptyMessage: string;
  errorMessage: string;
  onRetry?: () => void;
  /** Makes each row tappable (to edit or delete it). */
  onPressRow?: (id: string) => void;
};

/** Dated entries as hairline rows: date on the left, value in mono on the right. */
export function MeasurementHistoryList({
  isLoading,
  error,
  rows,
  emptyMessage,
  errorMessage,
  onRetry,
  onPressRow,
}: MeasurementHistoryListProps) {
  if (isLoading) {
    return (
      <View className="gap-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </View>
    );
  }

  if (error) {
    return <ErrorState title={errorMessage} onRetry={onRetry} />;
  }

  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <View>
      {rows.map((row) => (
        <Pressable
          key={row.id}
          disabled={!onPressRow}
          onPress={() => onPressRow?.(row.id)}
          accessibilityRole={onPressRow ? "button" : undefined}
          accessibilityLabel={`${row.dateText}, ${row.valueText}`}
          accessibilityHint={
            onPressRow ? "Edit or delete this entry" : undefined
          }
          className="border-separator -mx-4 h-12 flex-row items-center gap-2 border-b px-4 active:opacity-80"
        >
          <Text variant="meta" className="text-text-3 flex-1">
            {row.dateText.toUpperCase()}
          </Text>
          <Text variant="numeral" className="text-[15px]">
            {row.valueText}
          </Text>
          {onPressRow ? (
            <Icon as={ChevronRight} className="text-text-4 size-4" />
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
