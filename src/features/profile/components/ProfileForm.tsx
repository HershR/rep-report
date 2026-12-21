import { View } from "react-native";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { DateOfBirthField } from "@/features/profile/components/DateOfBirthField";
import type { ProfileFormValues } from "@/features/profile/utils/profileForm";
import { cn } from "@/lib/utils";

type ProfileFormProps = {
  values: ProfileFormValues;
  onChange: (values: ProfileFormValues) => void;
  /** Shown under the name field, e.g. when the name was left empty. */
  nameError?: string | null;
  autoFocusName?: boolean;
  className?: string;
};

/** Name and date of birth: the fields onboarding and "Edit profile" share. */
export function ProfileForm({
  values,
  onChange,
  nameError,
  autoFocusName,
  className,
}: ProfileFormProps) {
  return (
    <View className={cn("gap-4", className)}>
      <View className="gap-2">
        <Label>What should we call you?</Label>
        <Input
          value={values.displayName}
          onChangeText={(displayName) => onChange({ ...values, displayName })}
          placeholder="Display name"
          autoFocus={autoFocusName}
        />
        {nameError ? (
          <Text className="text-destructive text-sm">{nameError}</Text>
        ) : null}
      </View>

      <DateOfBirthField
        value={values.dateOfBirth}
        onChange={(dateOfBirth) => onChange({ ...values, dateOfBirth })}
      />
    </View>
  );
}
