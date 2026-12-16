import { ACTION_BLUE } from "@/lib/brand";
import { Stack, usePathname, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

import { SessionProvider } from "@/lib/session";
const menu = [
  ["/", "首頁"], ["/orders/new", "下單"], ["/member", "我的"],
] as const;

function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const current = menu.find(([path]) => path === pathname)?.[0] ?? "/member";
  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={{ backgroundColor: ACTION_BLUE }}>
      <View style={{ flexDirection: "row", alignItems: "center", height: 64 }}>
        {menu.map(([path, label]) => (
          <Pressable key={path} accessibilityRole="tab" accessibilityState={{ selected: current === path }}
            onPress={() => router.navigate(path)}
            style={{ flex: 1, height: "100%", alignItems: "center", justifyContent: "center" }}>
            {path === "/orders/new" ? (
              <View style={{ width: 68, height: 68, transform: [{ translateY: -10 }] }}>
                <View pointerEvents="none" style={{ position: "absolute", left: 5, top: 4,
                  width: 68, height: 68, borderRadius: 34, backgroundColor: current === path ? "#ff48b0" : "#fff" }} />
                <View style={{ flex: 1, borderRadius: 34, justifyContent: "center",
                  backgroundColor: current === path ? "#fff" : "#ff48b0" }}>
                  <Text style={{ textAlign: "center", includeFontPadding: false, fontWeight: "900", fontSize: 19,
                    color: current === path ? "#bc1465" : "#fff" }}>{label}</Text>
                </View>
              </View>
            ) : (
              <Text style={{ fontWeight: "900", fontSize: 17, textAlign: "center",
                includeFontPadding: false, color: current === path ? "#ff48b0" : "#fff" }}>{label}</Text>
            )}
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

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
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="member" options={{ title: "我的" }} />
        <Stack.Screen name="login" options={{ title: "登入" }} />
        <Stack.Screen name="profile" options={{ title: "會員資料" }} />
        <Stack.Screen name="orders/index" options={{ title: "我的訂單" }} />
        <Stack.Screen name="orders/new" options={{ title: "建立印單" }} />
        <Stack.Screen name="orders/[id]" options={{ title: "訂單" }} />
        <Stack.Screen name="auth/callback" options={{ title: "登入" }} />
      </Stack>
      <Navigation />
    </SessionProvider>
  );
}
