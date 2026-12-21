import { useState } from "react";
import { View } from "react-native";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

type WorkoutOptionsSheetProps = {
  open: boolean;
  /** The workout's current name; the field starts from it each time it opens. */
  name: string;
  onOpen: () => void;
  /** Closed by any means - the typed name is committed either way. */
  onClose: (name: string) => void;
};

/** Options for the workout in progress: rename it. */
export function WorkoutOptionsSheet({
  open,
  name,
  onOpen,
  onClose,
}: WorkoutOptionsSheetProps) {
  const [nameDraft, setNameDraft] = useState(name);
  // Start from the current name each time the sheet opens (derived state,
  // adjusted during render rather than in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setNameDraft(name);
  }

  // Committed on close as well as on submit: swiping the sheet away used to
  // drop a rename that was never blurred.
  const close = () => onClose(nameDraft);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) onOpen();
        else close();
      }}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Workout options</SheetTitle>
        </SheetHeader>
        <View className="gap-2">
          <Label>Name</Label>
          <Input
            value={nameDraft}
            onChangeText={setNameDraft}
            onSubmitEditing={close}
            returnKeyType="done"
            placeholder="Workout"
          />
        </View>
      </SheetContent>
    </Sheet>
  );
}
