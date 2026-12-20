import { Input } from "@/components/ui/input";
import type {
  MeasurementDraft,
  MeasurementInputMode,
} from "@/features/measurements/measurementInput";

type MeasurementFieldsProps = {
  mode: MeasurementInputMode;
  draft: MeasurementDraft;
  onChange: (draft: MeasurementDraft) => void;
  /** For a single-value field, e.g. "Weight (lb)". */
  placeholder: string;
  editable?: boolean;
  onSubmit?: () => void;
};

/**
 * The input(s) for one measurement: a single decimal field, or feet + inches
 * for imperial height. Rendered as flex-1 siblings, so the parent row decides
 * what sits beside them.
 */
export function MeasurementFields({
  mode,
  draft,
  onChange,
  placeholder,
  editable = true,
  onSubmit,
}: MeasurementFieldsProps) {
  if (mode.kind === "feetInches") {
    return (
      <>
        <Input
          className="flex-1"
          value={draft.feet}
          onChangeText={(feet) => onChange({ ...draft, feet })}
          placeholder="Feet"
          keyboardType="number-pad"
          editable={editable}
          accessibilityLabel="Height, feet"
        />
        <Input
          className="flex-1"
          value={draft.inches}
          onChangeText={(inches) => onChange({ ...draft, inches })}
          placeholder="Inches"
          keyboardType="decimal-pad"
          editable={editable}
          accessibilityLabel="Height, inches"
          onSubmitEditing={onSubmit}
        />
      </>
    );
  }

  return (
    <Input
      className="flex-1"
      value={draft.value}
      onChangeText={(value) => onChange({ ...draft, value })}
      placeholder={placeholder}
      keyboardType="decimal-pad"
      editable={editable}
      accessibilityLabel={placeholder}
      onSubmitEditing={onSubmit}
    />
  );
}
