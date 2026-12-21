import Storage from "expo-sqlite/kv-store";
import { AppState } from "react-native";
import { create } from "zustand";

import {
  cancelRestAlert,
  scheduleRestAlert,
  wasRestAlertPresented,
} from "@/features/workouts/restTimer/restTimerNotifications";
import {
  parsePersistedRest,
  REST_TIMER_STORAGE_KEY,
  secondsUntil,
  serializeRest,
  type PersistedRest,
} from "@/features/workouts/restTimer/restTimerSnapshot";

/**
 * The rest countdown between sets. It lives here rather than in the workout
 * screen so it survives that screen unmounting: hiding the workout to the mini
 * bar used to drop a running rest with no alert at all.
 *
 * Time is derived from a wall-clock `endsAt`, so it stays right across JS
 * stalls and backgrounding; the 1s ticker only drives re-renders and spots the
 * end. `endsAt` is also kept in expo-sqlite's key-value store (its own small
 * database, not the app's), so a rest still running when the app is killed
 * comes back with it.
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

// --- Persistence -------------------------------------------------------------
// Synchronous on purpose: the writes are one tiny row, and keeping them in
// call order means a quick start-then-skip can't leave a stale rest on disk.

function persist(rest: PersistedRest | null): void {
  try {
    if (rest) Storage.setItemSync(REST_TIMER_STORAGE_KEY, serializeRest(rest));
    else Storage.removeItemSync(REST_TIMER_STORAGE_KEY);
  } catch (error) {
    console.warn("Couldn't persist the rest timer", error);
  }
}

function readPersisted(): string | null {
  try {
    return Storage.getItemSync(REST_TIMER_STORAGE_KEY);
  } catch (error) {
    console.warn("Couldn't restore the rest timer", error);
    return null;
  }
}

function initialState(): RestTimerState {
  const idle = {
    endsAt: null,
    totalSeconds: 0,
    remainingSeconds: 0,
    announcedAt: null,
  };
  const restored = parsePersistedRest(readPersisted(), Date.now());
  if (restored.kind === "expired") {
    // It ended while the app was closed - the OS alert was the announcement.
    // Clear any alert still pending (an inexact alarm can lag) so a stale
    // banner doesn't turn up later.
    persist(null);
    void cancelRestAlert().catch(() => {});
  }
  if (restored.kind !== "running") return idle;
  return {
    ...idle,
    endsAt: restored.rest.endsAt,
    totalSeconds: restored.rest.totalSeconds,
    remainingSeconds: restored.remainingSeconds,
  };
}

export const useRestTimerStore = create<RestTimerState>(initialState);

const { getState, setState } = useRestTimerStore;

// --- Ticking -----------------------------------------------------------------

let ticker: ReturnType<typeof setInterval> | null = null;

function stopTicker() {
  if (ticker !== null) clearInterval(ticker);
  ticker = null;
}

// --- Announcing ---------------------------------------------------------------
// The store only decides *when* the user must be told a rest is over; how (a
// toast and a haptic, see `announceRestComplete`) is registered by the app
// shell, which keeps this module free of UI.

type RestCompleteListener = () => void;

const restCompleteListeners = new Set<RestCompleteListener>();

/**
 * Called each time a rest runs out and the app itself must say so. Returns the
 * unsubscribe. A rest that ended while the app was closed is never announced
 * (the OS notification was the alert).
 */
export function onRestComplete(listener: RestCompleteListener): () => void {
  restCompleteListeners.add(listener);
  return () => {
    restCompleteListeners.delete(listener);
  };
}

function announce() {
  setState({ announcedAt: Date.now() });
  for (const listener of restCompleteListeners) listener();
}

function finish(endsAt: number, now: number) {
  stopTicker();
  setState({ endsAt: null, remainingSeconds: 0 });
  persist(null);

  if (now - endsAt <= LATE_TOLERANCE_MS) {
    // Watching it run out: the toast is the alert, and the handler hides the
    // matching OS notification.
    announce();
    void cancelRestAlert().catch(() => {});
    return;
  }

  // Back from the background after the end. The OS alert is only proof the
  // user was told if it was actually shown - refused permission, or an
  // inexact alarm that hasn't fired yet, means nobody told them.
  void wasRestAlertPresented()
    .catch(() => false)
    .then((presented) => {
      if (!presented) announce();
      return cancelRestAlert();
    })
    .catch(() => {});
}

function tick() {
  const { endsAt } = getState();
  if (endsAt === null) {
    stopTicker();
    return;
  }
  const now = Date.now();
  if (now >= endsAt) {
    // In the background the scheduled notification is the alert. Wait for the
    // app to come back before deciding whether to announce it in-app too
    // (Android keeps JS running a while; cancelling the alert here would
    // silence the user).
    if (AppState.currentState !== "active") {
      stopTicker();
      setState({ remainingSeconds: 0 });
      return;
    }
    finish(endsAt, now);
    return;
  }
  setState({ remainingSeconds: secondsUntil(endsAt, now) });
}

function startTicker() {
  if (ticker === null) ticker = setInterval(tick, 1000);
}

AppState.addEventListener("change", (status) => {
  if (status !== "active" || getState().endsAt === null) return;
  tick();
  startTicker();
});

if (getState().endsAt !== null) startTicker();

/** Schedules the OS alert; failures (e.g. unsupported in Expo Go) leave the in-app timer working. */
function scheduleAlert(endsAt: number) {
  void scheduleRestAlert(endsAt).catch(() => {});
}

// --- Actions -----------------------------------------------------------------

/** Start (or restart) a rest to a full duration. */
export function startRest(seconds: number) {
  if (seconds <= 0) return;
  const endsAt = Date.now() + seconds * 1000;
  setState({ endsAt, totalSeconds: seconds, remainingSeconds: seconds });
  persist({ endsAt, totalSeconds: seconds });
  startTicker();
  scheduleAlert(endsAt);
}

/** Add or remove time from the running rest; never earlier than now. */
export function addRestTime(deltaSeconds: number) {
  const { endsAt, totalSeconds } = getState();
  if (endsAt === null) return;
  const now = Date.now();
  const next = Math.max(now, endsAt + deltaSeconds * 1000);
  setState({ endsAt: next, remainingSeconds: secondsUntil(next, now) });
  persist({ endsAt: next, totalSeconds });
  scheduleAlert(next);
}

/** End the rest now without announcing it - skipped, or the workout ended. */
export function skipRest() {
  stopTicker();
  setState({ endsAt: null, remainingSeconds: 0 });
  persist(null);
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
