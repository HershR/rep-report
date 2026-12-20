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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PortalHost } from "@rn-primitives/portal";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "nativewind";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Toaster } from "sonner-native";

import { initializeDatabase } from "@/db/init";
import { NAV_THEME, THEME } from "@/lib/theme";
import { useDrizzleStudio } from "expo-drizzle-studio-plugin";
import { sqlite } from "@/db/client";
import { ErrorState } from "@/components/common";
import { configureRestTimerNotifications } from "@/features/workouts/restTimer/restTimerNotifications";
import { isRestHandledInApp } from "@/features/workouts/restTimer/restTimerStore";
import { WgerUnavailableError } from "@/services/wger/client";

SplashScreen.preventAutoHideAsync().catch(() => {
  // already hidden; nothing to do
});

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
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View
      style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: THEME.background }}
    >
      <ErrorState
        title="Something went wrong"
        message={error.message}
        onRetry={() => void retry()}
      />
    </View>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // When WGER is unreachable a retry fails the same way, only later -
            // offline used to mean ~7s of spinner before any message.
            // Everything else keeps the default backoff.
            retry: (failureCount, error) =>
              !(error instanceof WgerUnavailableError) && failureCount < 3,
          },
        },
      }),
  );
  const [fontsLoaded, fontError] = useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    IBMPlexMono_500Medium,
    IBMPlexMono_600SemiBold,
  });
  const colors = THEME;

  useEffect(() => {
    initializeDatabase().catch((error) => {
      console.error("DB init failed", error);
    });
  }, []);
  useDrizzleStudio(sqlite);

  // Before any rest can end: decides whether a rest notification that arrives
  // while the app is open is shown or left to the in-app toast.
  useEffect(() => {
    configureRestTimerNotifications(isRestHandledInApp).catch((error) => {
      console.warn("Rest timer notifications unavailable", error);
    });
  }, []);

  // Hold the splash until the faces are ready, so text never paints in the
  // fallback and reflows. A font error still releases it - shipping the
  // system stack beats hanging on the splash.
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ForceDarkScheme />
          <ThemeProvider value={NAV_THEME}>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: colors.card },
                headerTintColor: colors.foreground,
                headerShadowVisible: false,
                contentStyle: { backgroundColor: colors.background },
                headerShown: false,
              }}
            >
              <Stack.Screen
                name="workout/active"
                options={{ presentation: "modal" }}
              />
            </Stack>
            <PortalHost />
            <Toaster theme="dark" position="top-center" />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
