const { getDefaultConfig } = require("expo/metro-config");

// Expo ya configura Metro para monorepos (watchFolders y node_modules de la raíz).
const config = getDefaultConfig(__dirname);

// @tartean/domain exporta también generadores de ids que usan node:crypto. La app solo usa
// los esquemas zod (Password, AcceptInvitationBody), así que ese módulo se resuelve a vacío.
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "node:crypto") return { type: "empty" };
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
