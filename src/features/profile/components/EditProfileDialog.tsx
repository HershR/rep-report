import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Text } from "@/components/ui/text";
import { ProfileForm } from "@/features/profile/components/ProfileForm";
import { useProfile } from "@/features/profile/hooks/useProfile";
import {
  isProfileFormComplete,
  profileFormValuesFrom,
  toProfileInput,
  type ProfileFormValues,
  type ProfileInput,
} from "@/features/profile/utils/profileForm";

type EditProfileDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "Edit profile" on the Profile tab, pre-filled from the stored profile. */
export function EditProfileDialog({
  open,
  onOpenChange,
}: EditProfileDialogProps) {
  const { profile, saveProfile, isSaving } = useProfile();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted only while open, so every opening starts from what's stored. */}
        <EditProfileBody
          initialValues={profileFormValuesFrom(profile)}
          isSaving={isSaving}
          onCancel={() => onOpenChange(false)}
          onSave={async (input) => {
            await saveProfile(input);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditProfileBody({
  initialValues,
  isSaving,
  onCancel,
  onSave,
}: {
  initialValues: ProfileFormValues;
  isSaving: boolean;
  onCancel: () => void;
  onSave: (input: ProfileInput) => Promise<void>;
}) {
  const [values, setValues] = useState(initialValues);

  const onSubmit = () => {
    // A name is required; an empty one just doesn't save.
    if (!isProfileFormComplete(values)) return;
    void onSave(toProfileInput(values));
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit profile</DialogTitle>
      </DialogHeader>

      <ProfileForm values={values} onChange={setValues} />

      <DialogFooter>
        <Button variant="outline" onPress={onCancel}>
          <Text>Cancel</Text>
        </Button>
        <Button loading={isSaving} onPress={onSubmit}>
          <Text>Save</Text>
        </Button>
      </DialogFooter>
    </>
  );
}
