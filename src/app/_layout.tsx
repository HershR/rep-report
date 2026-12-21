import "@/global.css";

import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
} from "@expo-google-fonts/archivo";
import {
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
} from "@expo-google-fonts/ibm-plex-mono";
import { ThemeProvider } from "@react-navigation/native";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { PortalHost } from "@rn-primitives/portal";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { toast, Toaster } from "sonner-native";

import { initializeDatabase } from "@/db/init";
import { importV1DatabaseOnStartup } from "@/features/backup/repositories/v1ImportRepository";
import {
  v1ImportMessage,
  type V1ImportSummary,
} from "@/features/backup/v1Import";
import {
  createQueryClient,
  syncQueryFocusWithAppState,
} from "@/lib/queryClient";
import { NAV_THEME, THEME } from "@/lib/theme";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import { sqlite } from "@/db/client";
import { ErrorState } from "@/components/common";
import { appSettingsQueryOptions } from "@/features/settings/hooks/useAppSettings";
import { useProfile } from "@/features/profile/hooks/useProfile";
import { configureRestTimerNotifications } from "@/features/workouts/restTimer/restTimerNotifications";
import { announceRestComplete } from "@/features/workouts/restTimer/announceRestComplete";
import {
  isRestHandledInApp,
  onRestComplete,
} from "@/features/workouts/restTimer/restTimerStore";

SplashScreen.preventAutoHideAsync().catch(() => {
  // already hidden; nothing to do
});

// The rest timer store decides when a rest's end must be announced in-app;
// this is how (toast + haptic). Registered at module load, before the store's
// ticker can first fire, so no end is missed.
onRestComplete(announceRestComplete);

/**
 * The app is dark only. NativeWind still needs the scheme pinned so `dark:`
 * variants resolve; the CSS custom properties are dark in :root regardless.
 */
function ForceDarkScheme() {
  const { setColorScheme } = useColorScheme();

  useEffect(() => {
    setColorScheme("dark");
  }, [setColorScheme]);

  return null;
}

/**
 * Expo Router renders this in place of the whole app when a render throws, so
 * one bad screen shows a recoverable message instead of a blank screen. It sits
 * outside every provider, so it uses only plain views.
 */
export function ErrorBoundary({
  error,
  retry,
}: {
  error: Error;
  retry: () => Promise<void>;
}) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        backgroundColor: THEME.background,
      }}
    >
      <ErrorState
        title="Something went wrong"
        message={error.message}
        onRetry={() => void retry()}
      />
    </View>
  );
}

type DatabaseState =
  | { kind: "loading" }
  | { kind: "ready"; importedFromV1: V1ImportSummary | null }
  | { kind: "failed"; message: string };

/**
 * Nothing may read or write the database before migrations finish - they run
 * with foreign keys off (see db/migrate.ts) - so the navigator isn't mounted
 * until this resolves. Gating here rather than in the index route also covers
 * cold starts through a deep link, which never visit the index route.
 */
function useDatabase(): DatabaseState & { retry: () => void } {
  const [state, setState] = useState<DatabaseState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    initializeDatabase()
      // The first launch on a phone that had v1 brings its data over, before
      // any screen reads the database.
      .then(() => importV1DatabaseOnStartup())
      .then((importedFromV1) => {
        if (!cancelled) setState({ kind: "ready", importedFromV1 });
      })
      .catch((error: unknown) => {
        console.error("DB init failed", error);
        if (!cancelled) {
          setState({
            kind: "failed",
            message: error instanceof Error ? error.message : String(error),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }, []);
  return { ...state, retry };
}

function LaunchError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        padding: 24,
        backgroundColor: THEME.background,
      }}
    >
      <ErrorState
        title="Couldn't open your data"
        message={message}
        onRetry={onRetry}
      />
    </View>
  );
}

/**
 * The route tree, split by whether a profile exists. Protected screens drop
 * out of the stack the moment their guard flips, so finishing onboarding,
 * restoring a backup or deleting all data needs no navigation call: the stack
 * rebuilds around the new state and nothing stale is left underneath.
 */
function AppNavigator({ onReady }: { onReady: () => void }) {
  const { profile, isLoading, error, refetch } = useProfile();
  // A restore or wipe resets the whole query cache, so the profile query goes
  // back to loading. Only the first load may hold the navigator back; after
  // that, keep the last known answer until the refetch lands instead of
  // unmounting every screen.
  const current = isLoading || error ? null : profile !== null;
  const [knownHasProfile, setKnownHasProfile] = useState<boolean | null>(null);
  // Derived state, updated during render (React's documented pattern) rather
  // than in an effect, so the guard never lags a render behind.
  if (current !== null && current !== knownHasProfile)
    setKnownHasProfile(current);
  const hasProfile = current ?? knownHasProfile;
  // Screens convert units on their first render; with settings still loading
  // they would use the fallback units. Only pending on first launch: a restore
  // or wipe refetches settings in place.
  const settingsPending = useQuery(appSettingsQueryOptions).isPending;

  const settled = (hasProfile !== null && !settingsPending) || Boolean(error);
  useEffect(() => {
    if (settled) onReady();
  }, [settled, onReady]);

  if (hasProfile === null || settingsPending) {
    return error ? (
      <LaunchError message={error.message} onRetry={() => void refetch()} />
    ) : null;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: THEME.card },
        headerTintColor: THEME.foreground,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: THEME.background },
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Protected guard={hasProfile}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="workout/active"
          options={{ presentation: "modal" }}
        />
        <Stack.Screen name="workout/[workoutId]" />
        <Stack.Screen name="workout/template/new" />
        <Stack.Screen name="workout/template/[templateId]" />
        <Stack.Screen name="exercise/new" />
        <Stack.Screen name="exercise/[exerciseId]" />
        <Stack.Screen name="exercise/edit/[exerciseId]" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="profile/weight-history" />
        <Stack.Screen name="profile/height-history" />
        <Stack.Screen name="profile/measurements" />
        <Stack.Screen name="profile/measurements/[type]" />
        <Stack.Screen name="tools/plate-calculator" />
      </Stack.Protected>
      <Stack.Protected guard={!hasProfile}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  useEffect(syncQueryFocusWithAppState, []);
  const [fontsLoaded, fontError] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });
  const database = useDatabase();
  const [navigatorReady, setNavigatorReady] = useState(false);
  const onNavigatorReady = useCallback(() => setNavigatorReady(true), []);
  useDrizzleStudio(sqlite);

  // Before any rest can end: decides whether a rest notification that arrives
  // while the app is open is shown or left to the in-app toast.
  useEffect(() => {
    configureRestTimerNotifications(isRestHandledInApp).catch((error) => {
      console.warn("Rest timer notifications unavailable", error);
    });
  }, []);

  // Hold the splash until the faces are ready (so text never paints in the
  // fallback and reflows) and until the database and profile are, so the
  // first screen drawn is the right one. A font error still releases it -
  // shipping the system stack beats hanging on the splash - and so does a
  // database failure, which has its own screen.
  const fontsSettled = fontsLoaded || Boolean(fontError);
  const showSplash =
    !fontsSettled ||
    database.kind === "loading" ||
    (database.kind === "ready" && !navigatorReady);
  useEffect(() => {
    if (!showSplash) SplashScreen.hideAsync().catch(() => {});
  }, [showSplash]);

  // Said once the first screen is up, so the splash doesn't hide it.
  const importedFromV1 =
    database.kind === "ready" ? database.importedFromV1 : null;
  useEffect(() => {
    if (!navigatorReady || !importedFromV1) return;
    toast.success("Welcome to v2", {
      description: v1ImportMessage(importedFromV1),
      duration: 8000,
    });
  }, [navigatorReady, importedFromV1]);

  if (!fontsSettled) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ForceDarkScheme />
          <ThemeProvider value={NAV_THEME}>
            <StatusBar style="light" />
            {database.kind === "failed" ? (
              <LaunchError
                message={database.message}
                onRetry={database.retry}
              />
            ) : database.kind === "ready" ? (
              <AppNavigator onReady={onNavigatorReady} />
            ) : null}
            <PortalHost />
            <Toaster theme="dark" position="top-center" />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
