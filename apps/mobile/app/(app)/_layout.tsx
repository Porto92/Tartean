import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";
import { TodayProvider } from "../../src/today/TodayProvider";

/** Todo lo que hay dentro exige sesión. */
export default function AppLayout() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/" />;
  return (
    <TodayProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </TodayProvider>
  );
}
