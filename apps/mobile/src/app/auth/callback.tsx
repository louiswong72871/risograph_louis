import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Text, View } from "react-native";

export default function AuthCallbackScreen() {
  const router = useRouter();
  useEffect(() => {
    const timer = setTimeout(() => router.replace("/orders"), 400);
    return () => clearTimeout(timer);
  }, [router]);
  return (
    <View style={{ flex: 1, padding: 20 }}>
      <Text>正在完成登入…</Text>
    </View>
  );
}
