import { format } from "date-fns";
import { useRef, useState } from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import type { Measurement } from "@/features/measurements/types";
import { MeasurementFields } from "@/features/measurements/components/MeasurementFields";
import {
  draftFromValue,
  parseDraft,
  type MeasurementDraft,
  type MeasurementInputMode,
} from "@/features/measurements/measurementInput";

type MeasurementEditSheetProps = {
  /** The entry being edited; `null` closes the sheet. */
  entry: Measurement | null;
  mode: MeasurementInputMode;
  /** e.g. "Weight (lb)". */
  placeholder: string;
  isSaving: boolean;
  onClose: () => void;
  /** Saves a canonical value (kg or cm); resolves `true` once saved. */
  onSave: (entry: Measurement, value: number) => Promise<boolean>;
  /** Asks to delete; the caller confirms first. */
  onDelete: (entry: Measurement) => void;
};

const SAVE_FAILED = "Couldn't save that change. Please try again.";

/** Correct or delete one dated entry. */
export function MeasurementEditSheet({
  entry,
  onClose,
  ...props
}: MeasurementEditSheetProps) {
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      {entry ? (
        // Keyed, so each entry opens with its own value in the field.
        <EditSheetBody
          key={entry.id}
          entry={entry}
          onClose={onClose}
          {...props}
        />
      ) : null}
    </Sheet>
  );
}

function EditSheetBody({
  entry,
  mode,
  placeholder,
  isSaving,
  onClose,
  onSave,
  onDelete,
}: Omit<MeasurementEditSheetProps, "entry"> & { entry: Measurement }) {
  const [draft, setDraft] = useState<MeasurementDraft>(() =>
    draftFromValue(entry.value, mode),
  );
  const [error, setError] = useState<string | null>(null);
  // `isSaving` lags a tap by a render; this blocks a second save meanwhile.
  const submittingRef = useRef(false);

  const onChange = (next: MeasurementDraft) => {
    setDraft(next);
    if (error) setError(null);
  };

  const onPressSave = async () => {
    if (submittingRef.current) return;
    // The stored value is passed along, so an untouched field saves exactly
    // what was there rather than its rounded display.
    const parsed = parseDraft(draft, mode, entry.value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    if (parsed.value === entry.value) {
      onClose();
      return;
    }
    submittingRef.current = true;
    const saved = await onSave(entry, parsed.value).catch(() => false);
    submittingRef.current = false;
    if (saved) onClose();
    else setError(SAVE_FAILED);
  };

  return (
    <SheetContent>
      <SheetHeader>
        <SheetTitle>Edit entry</SheetTitle>
        <SheetDescription>
          {format(new Date(entry.measuredAt), "PPP")}
        </SheetDescription>
      </SheetHeader>

      <View className="gap-1.5">
        <View className="flex-row items-center gap-2">
          <MeasurementFields
            mode={mode}
            draft={draft}
            onChange={onChange}
            placeholder={placeholder}
            editable={!isSaving}
            onSubmit={() => void onPressSave()}
          />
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

      <Button loading={isSaving} onPress={() => void onPressSave()}>
        <Text>Save</Text>
      </Button>
      <Button
        variant="ghost"
        disabled={isSaving}
        onPress={() => onDelete(entry)}
      >
        <Text className="text-destructive">Delete entry</Text>
      </Button>
    </SheetContent>
  );
}
