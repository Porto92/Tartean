import { useFonts } from "expo-font";
import { PlayfairDisplay_500Medium } from "@expo-google-fonts/playfair-display/500Medium";
import { DMSans_400Regular } from "@expo-google-fonts/dm-sans/400Regular";
import { DMSans_500Medium } from "@expo-google-fonts/dm-sans/500Medium";
import { DMSans_600SemiBold } from "@expo-google-fonts/dm-sans/600SemiBold";

/** Playfair Display y DM Sans (licencia OFL) en TTF: React Native no usa los woff2 del paquete de tokens. */
export function useTarteanFonts(): boolean {
  const [loaded, error] = useFonts({ PlayfairDisplay_500Medium, DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold });
  // Si una fuente falla, seguimos con la del sistema: mejor eso que una app que no abre.
  return loaded || error !== null;
}
