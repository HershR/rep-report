import * as Haptics from "expo-haptics";
import { BellRing } from "lucide-react-native";
import { toast } from "sonner-native";

import { Icon } from "@/components/ui/icon";
import { THEME } from "@/lib/theme";

/** The in-app half of the rest alert: works on any screen, not just the workout. */
export function announceRestComplete(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  toast("Rest complete", {
    icon: <Icon as={BellRing} size={18} color={THEME.primary} />,
    duration: 2500,
  });
}
