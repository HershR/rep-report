import { Redirect } from "expo-router";

import { useProfile } from "@/features/profile/hooks/useProfile";

/**
 * Entry route. The root layout has already run migrations and loaded the
 * profile before mounting the navigator, so this only picks the first screen.
 */
export default function Index() {
  const { profile } = useProfile();
  return <Redirect href={profile ? "/(tabs)/home" : "/onboarding"} />;
}
