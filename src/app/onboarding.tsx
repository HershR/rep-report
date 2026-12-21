import { useState } from "react";
import { View } from "react-native";
import { toast } from "sonner-native";

import { CustomScreen } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { restoreErrorDescription } from "@/features/backup/errors";
import { useDataManagement } from "@/features/backup/hooks/useDataManagement";
import { ProfileForm } from "@/features/profile/components/ProfileForm";
import { useProfile } from "@/features/profile/hooks/useProfile";
import {
  EMPTY_PROFILE_FORM,
  isProfileFormComplete,
  toProfileInput,
  type ProfileFormValues,
} from "@/features/profile/utils/profileForm";

export default function OnboardingScreen() {
  const { saveProfile, isSaving } = useProfile();
  const { restoreData, isBusy: isRestoring } = useDataManagement();
  const [values, setValues] = useState(EMPTY_PROFILE_FORM);
  const [nameTouched, setNameTouched] = useState(false);

  const nameError = nameTouched && !isProfileFormComplete(values);

  const onChangeValues = (next: ProfileFormValues) => {
    setValues(next);
    if (isProfileFormComplete(next)) setNameTouched(false);
  };

  const onGetStarted = async () => {
    if (!isProfileFormComplete(values)) {
      setNameTouched(true);
      return;
    }
    await saveProfile(toProfileInput(values));
    // No navigation: the saved profile flips the root guard, which removes
    // this screen and lands on Home.
  };

  // A fresh install lands here, so this is where someone coming back from a
  // reinstall needs to find their backup.
  const onRestore = async () => {
    try {
      const outcome = await restoreData();
      if (outcome === "cancelled") return;
      // The restored profile flips the root guard to the main app.
      toast.success("Backup restored");
    } catch (error) {
      toast.error("Restore failed", {
        description: restoreErrorDescription(error),
      });
    }
  };

  return (
    <CustomScreen scroll>
      <View className="mt-10 gap-2">
        <Text variant="sectionLabel">WELCOME TO</Text>
        <Text variant="hero">Rep Report</Text>
        <Text variant="body" className="text-text-3 mt-1">
          Track workouts, save exercises, and watch your progress build - one
          set at a time. Everything stays on this device.
        </Text>
      </View>

      <ProfileForm
        className="mt-10 gap-5"
        values={values}
        onChange={onChangeValues}
        nameError={nameError ? "Enter your name to continue." : null}
        autoFocusName
      />

      <Button
        size="lg"
        className="mt-10"
        loading={isSaving}
        onPress={() => void onGetStarted()}
      >
        <Text>Get started</Text>
      </Button>
      <Button
        variant="ghost"
        className="mt-2"
        disabled={isRestoring}
        onPress={() => void onRestore()}
      >
        <Text className="text-text-3">Restore from a backup</Text>
      </Button>
    </CustomScreen>
  );
}
