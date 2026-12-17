// Metro sustituye process.env.EXPO_PUBLIC_* solo si se accede por nombre literal.
export const config = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, ""),
  userPoolId: process.env.EXPO_PUBLIC_USER_POOL_ID ?? "",
  userPoolClientId: process.env.EXPO_PUBLIC_USER_POOL_CLIENT_ID ?? "",
};
