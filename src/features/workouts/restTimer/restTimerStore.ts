import { AppState } from "react-native";
import { create } from "zustand";

import { announceRestComplete } from "@/features/workouts/restTimer/announceRestComplete";
import {
  cancelRestAlert,
  isRestAlertScheduled,
  scheduleRestAlert,
} from "@/features/workouts/restTimer/restTimerNotifications";

/**
 * The rest countdown between sets. It lives here rather than in the workout
 * screen so it survives that screen unmounting: hiding the workout to the mini
 * bar used to drop a running rest with no alert at all.
 *
 * Ephemeral session state (see CLAUDE.md): not persisted. Time is derived from
 * a wall-clock `endsAt`, so it stays right across JS stalls and backgrounding;
 * the 1s ticker only drives re-renders and spots the end.
 */

/** An end noticed later than this means the app was asleep, not watching. */
const LATE_TOLERANCE_MS = 2000;
/** How long after an in-app end a matching OS notification counts as a duplicate. */
const DUPLICATE_WINDOW_MS = 5000;

type RestTimerState = {
  /** Epoch ms the rest ends, or null when not resting. */
  endsAt: number | null;
  /** Duration the current rest was started with, for the progress bar. */
  totalSeconds: number;
  remainingSeconds: number;
  /** When a rest last ran out with the app open and the user was told. */
  announcedAt: number | null;
};

export const useRestTimerStore = create<RestTimerState>(() => ({
  endsAt: null,
  totalSeconds: 0,
  remainingSeconds: 0,
  announcedAt: null,
}));

const { getState, setState } = useRestTimerStore;

let ticker: ReturnType<typeof setInterval> | null = null;

function stopTicker() {
  if (ticker !== null) clearInterval(ticker);
  ticker = null;
}

function secondsUntil(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

function finish(endsAt: number, now: number) {
  stopTicker();
  setState({ endsAt: null, remainingSeconds: 0 });

  // In the background the scheduled notification is the alert - cancelling it
  // here (Android keeps JS running for a while) would silence the user.
  if (AppState.currentState !== "active") return;

  const late = now - endsAt > LATE_TOLERANCE_MS;
  // Back from the background after the end: the OS already told them, unless
  // notifications were refused.
  if (!late || !isRestAlertScheduled()) {
    setState({ announcedAt: now });
    announceRestComplete();
  }
  void cancelRestAlert().catch(() => {});
}

function tick() {
  const { endsAt } = getState();
  if (endsAt === null) {
    stopTicker();
    return;
  }
  const now = Date.now();
  if (now >= endsAt) {
    finish(endsAt, now);
    return;
  }
  setState({ remainingSeconds: secondsUntil(endsAt, now) });
}

function startTicker() {
  if (ticker === null) ticker = setInterval(tick, 1000);
}

/** Schedules the OS alert; failures (e.g. unsupported in Expo Go) leave the in-app timer working. */
function scheduleAlert(endsAt: number) {
  void scheduleRestAlert(endsAt).catch(() => {});
}

/** Start (or restart) a rest to a full duration. */
export function startRest(seconds: number) {
  if (seconds <= 0) return;
  const endsAt = Date.now() + seconds * 1000;
  setState({ endsAt, totalSeconds: seconds, remainingSeconds: seconds });
  startTicker();
  scheduleAlert(endsAt);
}

/** Add or remove time from the running rest; never earlier than now. */
export function addRestTime(deltaSeconds: number) {
  const { endsAt } = getState();
  if (endsAt === null) return;
  const now = Date.now();
  const next = Math.max(now, endsAt + deltaSeconds * 1000);
  setState({ endsAt: next, remainingSeconds: secondsUntil(next, now) });
  scheduleAlert(next);
}

/** End the rest now without announcing it - skipped, or the workout ended. */
export function skipRest() {
  stopTicker();
  setState({ endsAt: null, remainingSeconds: 0 });
  void cancelRestAlert().catch(() => {});
}

/**
 * For the notification handler: true while the app itself is covering this
 * rest, so a foreground OS notification would only duplicate it.
 */
export function isRestHandledInApp(): boolean {
  const { endsAt, announcedAt } = getState();
  if (endsAt !== null) return true;
  return announcedAt !== null && Date.now() - announcedAt < DUPLICATE_WINDOW_MS;
}
