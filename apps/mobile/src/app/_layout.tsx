import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

import { SessionProvider } from "@/lib/session";
import { STUDIO_NAME } from "@/lib/brand";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <SessionProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#fffaf2" },
          headerTintColor: "#1a1612",
          headerTitleStyle: { fontWeight: "800" },
          contentStyle: { backgroundColor: "#f3ecdf" },
        }}
      >
        <Stack.Screen name="index" options={{ title: STUDIO_NAME }} />
        <Stack.Screen name="login" options={{ title: "登入" }} />
        <Stack.Screen name="profile" options={{ title: "會員資料" }} />
        <Stack.Screen name="orders/index" options={{ title: "我的訂單" }} />
        <Stack.Screen name="orders/new" options={{ title: "建立印單" }} />
        <Stack.Screen name="orders/[id]" options={{ title: "訂單" }} />
        <Stack.Screen name="auth/callback" options={{ title: "登入" }} />
      </Stack>
    </SessionProvider>
  );
}
