import * as SecureStore from "expo-secure-store";
import type { TokenStore } from "@learnova/api-client";

const ACCESS = "learnova.access";
const REFRESH = "learnova.refresh";

/**
 * Session tokens live in the Keychain (iOS) or Keystore-backed storage
 * (Android), never in AsyncStorage. The access token is cached in memory to
 * avoid a secure-store read on every request.
 */
let accessCache: string | null | undefined;

export const tokenStore: TokenStore = {
  async getAccessToken() {
    if (accessCache === undefined) accessCache = await SecureStore.getItemAsync(ACCESS);
    return accessCache;
  },
  getRefreshToken() {
    return SecureStore.getItemAsync(REFRESH);
  },
  async setTokens({ accessToken, refreshToken }) {
    accessCache = accessToken;
    await SecureStore.setItemAsync(ACCESS, accessToken);
    await SecureStore.setItemAsync(REFRESH, refreshToken);
  },
  async clear() {
    accessCache = null;
    await SecureStore.deleteItemAsync(ACCESS);
    await SecureStore.deleteItemAsync(REFRESH);
  },
};
