import { useRef, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { MeasurementFields } from "@/features/measurements/components/MeasurementFields";
import {
  EMPTY_DRAFT,
  parseDraft,
  type MeasurementDraft,
  type MeasurementInputMode,
} from "@/features/measurements/measurementInput";

type MeasurementEntryFormProps = {
  mode: MeasurementInputMode;
  placeholder: string;
  isAdding?: boolean;
  /**
   * Saves a validated, canonical value (kg or cm). Resolves `true` once it's
   * saved; on `false` the form keeps what was typed and says it failed.
   */
  onAdd: (value: number) => Promise<boolean>;
};

const SAVE_FAILED = "Couldn't save that entry. Please try again.";

export function MeasurementEntryForm({
  mode,
  placeholder,
  isAdding = false,
  onAdd,
}: MeasurementEntryFormProps) {
  const [draft, setDraft] = useState<MeasurementDraft>(EMPTY_DRAFT);
  const [error, setError] = useState<string | null>(null);
  // `isAdding` lags a tap by a render; this closes the gap, so a quick double
  // tap can't insert the entry twice.
  const submittingRef = useRef(false);

  const onChange = (next: MeasurementDraft) => {
    setDraft(next);
    if (error) setError(null);
  };

  const onPressAdd = async () => {
    if (submittingRef.current) return;
    const parsed = parseDraft(draft, mode);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    submittingRef.current = true;
    const saved = await onAdd(parsed.value).catch(() => false);
    submittingRef.current = false;
    if (saved) {
      setDraft(EMPTY_DRAFT);
      setError(null);
    } else {
      setError(SAVE_FAILED);
    }
  };

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2">
        <MeasurementFields
          mode={mode}
          draft={draft}
          onChange={onChange}
          placeholder={placeholder}
          editable={!isAdding}
          onSubmit={() => void onPressAdd()}
        />
        <Button loading={isAdding} onPress={() => void onPressAdd()}>
          <Text>Add</Text>
        </Button>
      </View>
      {error ? (
        <Text
          className="text-destructive text-sm"
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
