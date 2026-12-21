import type { Profile } from "@/db/schema";
import {
  formatDateOfBirth,
  parseDateOfBirth,
} from "@/features/profile/utils/dateOfBirth";

/** What the profile form holds while it's being filled in. */
export type ProfileFormValues = {
  displayName: string;
  dateOfBirth: Date | null;
};

/** What `saveProfile` takes. */
export type ProfileInput = { displayName: string; dateOfBirth: string | null };

/** Onboarding starts blank. */
export const EMPTY_PROFILE_FORM: ProfileFormValues = {
  displayName: "",
  dateOfBirth: null,
};

/** The form pre-filled from the stored profile, for editing. */
export function profileFormValuesFrom(
  profile: Pick<Profile, "displayName" | "dateOfBirth"> | null,
): ProfileFormValues {
  return {
    displayName: profile?.displayName ?? "",
    dateOfBirth: parseDateOfBirth(profile?.dateOfBirth),
  };
}

/** A name is the only thing the profile needs. */
export function isProfileFormComplete(values: ProfileFormValues): boolean {
  return values.displayName.trim().length > 0;
}

/** The form as saved: trimmed name, date of birth as its calendar day. */
export function toProfileInput(values: ProfileFormValues): ProfileInput {
  return {
    displayName: values.displayName.trim(),
    dateOfBirth: values.dateOfBirth
      ? formatDateOfBirth(values.dateOfBirth)
      : null,
  };
}
