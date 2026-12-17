import type { ExpoConfig } from "expo/config";

// Los colores de este archivo son los del sistema operativo (splash, icono adaptativo), que no
// pueden leer el tema de la app: es el único sitio donde se escribe el lavanda (surface-200).
const LAVANDA = "#F1E7EE";

const config: ExpoConfig = {
  name: "Tartean",
  slug: "tartean",
  version: "0.1.0",
  scheme: "tartean",
  orientation: "portrait",
  userInterfaceStyle: "automatic",
  icon: "./assets/icon.png",
  ios: {
    bundleIdentifier: "app.tartean.paciente",
    supportsTablet: false,
  },
  android: {
    package: "app.tartean.paciente",
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: LAVANDA },
  },
  plugins: [
    "expo-router",
    "expo-secure-store",
    "expo-font",
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 200, backgroundColor: LAVANDA, resizeMode: "contain" }],
  ],
  extra: {
    // Las variables EXPO_PUBLIC_* se leen en src/config; aquí no se duplican.
  },
};

export default config;
