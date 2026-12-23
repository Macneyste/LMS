/* eslint-disable @typescript-eslint/no-require-imports */
// Native modules the app touches at import time, replaced with in-memory fakes.

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

jest.mock("expo-router", () => {
  const { Pressable } = require("react-native");
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) };
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    Link: ({ children }: { children: unknown }) => children,
    Redirect: () => null,
    Stack: () => null,
    Tabs: Object.assign(() => null, { Screen: () => null }),
    __esModule: true,
    default: { Pressable },
  };
});

jest.mock("react-native-safe-area-context", () => {
  const { View } = require("react-native");
  return {
    SafeAreaView: View,
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
