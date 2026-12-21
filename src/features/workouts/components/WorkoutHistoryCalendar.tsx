import { View } from "react-native";
import { Calendar } from "react-native-calendars";

import { useWorkoutCalendarMarks } from "@/features/workouts/hooks/useWorkoutCalendarMarks";
import { THEME } from "@/lib/theme";

type WorkoutHistoryCalendarProps = {
  /** `yyyy-MM-dd` of the day whose workouts are listed. */
  selectedDateKey: string;
  onSelectDate: (date: Date) => void;
};

const CALENDAR_THEME = {
  calendarBackground: THEME.card,
  dayTextColor: THEME.foreground,
  monthTextColor: THEME.foreground,
  textSectionTitleColor: THEME.text3,
  textDisabledColor: THEME.text4,
  todayTextColor: THEME.primary,
  arrowColor: THEME.primary,
  // The faces loaded in _layout.tsx, so the calendar matches the type around it.
  textMonthFontFamily: "Archivo_700Bold",
  textDayFontFamily: "IBMPlexMono_500Medium",
  textDayHeaderFontFamily: "IBMPlexMono_600SemiBold",
};

/** Month calendar of finished workouts, shaded by how much each day held. */
export function WorkoutHistoryCalendar({
  selectedDateKey,
  onSelectDate,
}: WorkoutHistoryCalendarProps) {
  const markedDates = useWorkoutCalendarMarks(selectedDateKey);

  return (
    <View className="border-border bg-card overflow-hidden rounded-lg border p-2">
      <Calendar
        current={selectedDateKey}
        markingType="custom"
        // Midday, so the picked day can't shift across a DST change.
        onDayPress={(day) =>
          onSelectDate(new Date(`${day.dateString}T12:00:00`))
        }
        markedDates={markedDates}
        theme={CALENDAR_THEME}
      />
    </View>
  );
}
