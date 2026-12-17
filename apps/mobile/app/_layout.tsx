import "react-native-get-random-values";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ThemeProvider, useTheme } from "../src/theme";
import { useTarteanFonts } from "../src/theme/fonts";
import { AuthProvider, useAuth } from "../src/auth/AuthProvider";
import { ActivationProvider } from "../src/activation/ActivationProvider";

void SplashScreen.preventAutoHideAsync();

function Navigator() {
  const theme = useTheme();
  const fontsReady = useTarteanFonts();
  const { loading } = useAuth();
  const ready = fontsReady && !loading;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors["surface-100"] }, animation: "fade" }} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ActivationProvider>
            <Navigator />
          </ActivationProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
