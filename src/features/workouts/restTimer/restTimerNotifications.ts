import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

/**
 * The OS-level half of the rest timer: a local notification scheduled for the
 * moment the rest ends, so the user hears about it with the app in the
 * background or the phone locked. Scheduled on the device - no push server,
 * nothing leaves the phone.
 *
 * There is only ever one rest, so the alert always uses the same identifier:
 * scheduling again replaces it and cancelling works even after the app was
 * killed and relaunched. An id held only in memory would be lost on relaunch,
 * and the old alert would fire on top of the next rest's.
 *
 * Android 12+ timing: exact alarms need SCHEDULE_EXACT_ALARM (declared in
 * app.json). It is granted by default on Android 12-13; on 14+ it is off unless
 * the user turns it on, and expo-notifications then falls back to an inexact
 * alarm that Doze may deliver late. USE_EXACT_ALARM would avoid that, but Play
 * restricts it to alarm and calendar apps, so it is deliberately not used. The
 * in-app side covers a late alert instead: coming back to the app after the
 * rest ended announces it unless the OS alert has actually been shown.
 */

const CHANNEL_ID = "rest-timer";
const ALERT_ID = "rest-timer";
const NOTIFICATION_KIND = "rest-timer";
/** Below this, the in-app countdown will beat the OS to it - don't bother. */
const MIN_LEAD_MS = 1000;

/**
 * Schedules and cancels run one at a time, in call order, so a slow schedule
 * (a permission prompt) can never land after a later cancel and leave an alert
 * for a rest that was skipped.
 */
let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task);
  queue = run.catch(() => {});
  return run;
}

function isRestTimerNotification(
  notification: Notifications.Notification,
): boolean {
  return (
    notification.request.identifier === ALERT_ID ||
    notification.request.content.data?.kind === NOTIFICATION_KIND
  );
}

/**
 * Run once at launch. `isHandledInApp` reports whether the in-app timer is
 * running or has just announced the end itself; while it is, a rest
 * notification arriving in the foreground is hidden so the user doesn't get a
 * banner on top of the toast. If the app was closed and reopened mid-rest, the
 * in-app timer is restored from disk and covers it the same way.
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

/** Schedules the alert for `endsAt` (epoch ms), replacing any previous one. */
export function scheduleRestAlert(endsAt: number): Promise<void> {
  return enqueue(async () => {
    // Same identifier replaces anyway; cancelling first also clears the old
    // alert when this one isn't scheduled (no permission, too close).
    await Notifications.cancelScheduledNotificationAsync(ALERT_ID);
    if (!(await hasPermission())) return;
    if (endsAt - Date.now() < MIN_LEAD_MS) return;

    await Notifications.scheduleNotificationAsync({
      identifier: ALERT_ID,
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
  });
}

export function cancelRestAlert(): Promise<void> {
  return enqueue(() =>
    Notifications.cancelScheduledNotificationAsync(ALERT_ID),
  );
}

/**
 * Whether the OS has actually shown the rest alert (it is in the
 * notification list). Being scheduled isn't enough: an inexact Android alarm
 * can still be pending well after the rest ended.
 */
export async function wasRestAlertPresented(): Promise<boolean> {
  const presented = await Notifications.getPresentedNotificationsAsync();
  return presented.some(isRestTimerNotification);
}
