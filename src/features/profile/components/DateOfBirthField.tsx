import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { format } from "date-fns";
import { useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";

/** Where the picker opens when no date is set yet. */
const DEFAULT_PICKER_DATE = new Date(2000, 0, 1);

type DateOfBirthFieldProps = {
  value: Date | null;
  onChange: (date: Date) => void;
};

/**
 * An optional date of birth: a button showing the picked date that opens the
 * system date picker, which closes again once a date is picked or dismissed.
 */
export function DateOfBirthField({ value, onChange }: DateOfBirthFieldProps) {
  const [showPicker, setShowPicker] = useState(false);

  const onPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (event.type === "dismissed") {
      setShowPicker(false);
      return;
    }
    if (!selected) return;
    onChange(selected);
    setShowPicker(false);
  };

  return (
    <View className="gap-2">
      <Label>Date of birth (optional)</Label>
      <Button variant="outline" onPress={() => setShowPicker(true)}>
        <Text>{value ? format(value, "PPP") : "Set date of birth"}</Text>
      </Button>
      {showPicker ? (
        <DateTimePicker
          mode="date"
          value={value ?? DEFAULT_PICKER_DATE}
          onChange={onPickerChange}
        />
      ) : null}
    </View>
  );
}
