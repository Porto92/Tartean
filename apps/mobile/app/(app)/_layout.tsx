import { Redirect, Stack } from "expo-router";
import { useAuth } from "../../src/auth/AuthProvider";

/** Todo lo que hay dentro exige sesión. */
export default function AppLayout() {
  const { session } = useAuth();
  if (!session) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
