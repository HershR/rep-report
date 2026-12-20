import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * The OS-level half of the rest timer: a local notification scheduled for the
 * moment the rest ends, so the user hears about it with the app in the
 * background or the phone locked. Scheduled on the device - no push server,
 * nothing leaves the phone.
 */

const CHANNEL_ID = "rest-timer";
const NOTIFICATION_KIND = "rest-timer";
/** Below this, the in-app countdown will beat the OS to it - don't bother. */
const MIN_LEAD_MS = 1000;

let scheduledId: string | null = null;
// Bumped by every schedule/cancel, so a slow schedule that resolves after a
// newer call (start, then skip, in quick succession) cancels itself instead of
// leaving an orphaned alert.
let generation = 0;

function isRestTimerNotification(notification: Notifications.Notification): boolean {
  return notification.request.content.data?.kind === NOTIFICATION_KIND;
}

/**
 * Run once at launch. `isHandledInApp` reports whether the in-app timer is
 * running or has just announced the end itself; while it is, a rest
 * notification arriving in the foreground is hidden so the user doesn't get a
 * banner on top of the toast. If the app was closed and reopened mid-rest, the
 * in-app timer is gone, so the notification is shown and is the only alert.
 */
export async function configureRestTimerNotifications(
  isHandledInApp: () => boolean,
): Promise<void> {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const show = !(isRestTimerNotification(notification) && isHandledInApp());
      return {
        shouldShowBanner: show,
        shouldShowList: show,
        shouldPlaySound: show,
        shouldSetBadge: false,
      };
    },
  });

  if (Platform.OS === "android") {
    // High importance so it shows as a heads-up banner, not just a tray icon.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Rest timer",
      description: "Tells you when your rest between sets is over.",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      sound: "default",
    });
  }
}

/**
 * Asks only when it matters: the first time a rest starts, not at launch.
 * A "no" is respected - the in-app timer still works without it.
 */
async function hasPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

async function cancelScheduled(): Promise<void> {
  const id = scheduledId;
  scheduledId = null;
  if (id) await Notifications.cancelScheduledNotificationAsync(id);
}

/** Schedules the alert for `endsAt` (epoch ms), replacing any previous one. */
export async function scheduleRestAlert(endsAt: number): Promise<void> {
  generation += 1;
  const myGeneration = generation;
  await cancelScheduled();
  if (!(await hasPermission())) return;
  if (myGeneration !== generation || endsAt - Date.now() < MIN_LEAD_MS) return;

  const id = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Rest complete",
      body: "Time for your next set.",
      sound: true,
      data: { kind: NOTIFICATION_KIND },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: endsAt,
      channelId: CHANNEL_ID,
    },
  });

  if (myGeneration !== generation) {
    await Notifications.cancelScheduledNotificationAsync(id);
    return;
  }
  scheduledId = id;
}

export async function cancelRestAlert(): Promise<void> {
  generation += 1;
  await cancelScheduled();
}

/** True when the OS has been told to announce the current rest. */
export function isRestAlertScheduled(): boolean {
  return scheduledId !== null;
}
