import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import { useSession } from "@/lib/session";

export default function HomeScreen() {
  const { config, configError, email, demoRole } = useSession();
  const signedIn = Boolean(email || demoRole);
  return (
    <View style={styles.page}>
      <Text style={styles.kicker}>RISOGRAPH / 孔版印刷</Text>
      <Text style={styles.title}>{STUDIO_NAME}</Text>
      <Text style={styles.body}>{STUDIO_TAGLINE}。在手機建立印單，付款仍走網頁上的 Stripe 結帳。</Text>
      {config?.demoMode ? (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>示範／待設定模式（Demo / Setup mode）</Text>
          <Text style={styles.bannerBody}>後端尚未接通 Supabase。你可以先以顧客身分試下單，不會真的收款或上傳。</Text>
        </View>
      ) : null}
      {configError ? <Text style={styles.error}>{configError}</Text> : null}
      <Link href={signedIn ? "/orders" : "/login"} asChild>
        <Pressable style={styles.primary}>
          <Text style={styles.primaryText}>{signedIn ? "查看我的訂單" : "登入或進入示範"}</Text>
        </Pressable>
      </Link>
      <Link href="/orders/new" asChild>
        <Pressable style={styles.secondary}>
          <Text style={styles.secondaryText}>建立印單</Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, gap: 12 },
  kicker: { color: "#2346d6", fontWeight: "800", letterSpacing: 1 },
  title: { fontSize: 40, fontWeight: "900", color: "#1a1612" },
  body: { fontSize: 16, lineHeight: 24, color: "#1a1612" },
  banner: { backgroundColor: "#f2c94c", borderWidth: 2, borderColor: "#1a1612", padding: 12, gap: 4 },
  bannerTitle: { fontWeight: "900" },
  bannerBody: { lineHeight: 20 },
  error: { color: "#9f1239", fontWeight: "700" },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
});
