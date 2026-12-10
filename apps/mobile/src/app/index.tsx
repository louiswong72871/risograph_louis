import { Link, Stack } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/lib/session";

export default function HomeScreen() {
  const { ready, config, configError, studioName, studioTagline, homeIntro, email, demoRole, signOut } =
    useSession();
  const signedIn = Boolean(email || demoRole);
  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: studioName }} />
      <Text style={styles.kicker}>RISOGRAPH / 孔版印刷</Text>
      <Text style={styles.title}>{studioName}</Text>
      <Text style={styles.body}>{studioTagline}</Text>
      {homeIntro ? <Text style={styles.body}>{homeIntro}</Text> : null}
      <Text style={styles.body}>在手機建立印單；付款會在系統瀏覽器打開 Stripe 或 PayMe，與網頁相同。</Text>
      {config?.demoMode ? (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>示範／待設定模式（Demo / Setup mode）</Text>
          <Text style={styles.bannerBody}>後端尚未接通 Supabase。你可以先以顧客身分試下單，不會真的收款或上傳。</Text>
        </View>
      ) : null}
      {!ready && !configError ? <Text>正在連接後端…</Text> : null}
      {configError ? <Text style={styles.error}>{configError}</Text> : null}
      {signedIn ? (
        <View style={styles.row}>
          <Text style={styles.signedIn}>{email ?? "示範顧客"}</Text>
          <Pressable onPress={() => void signOut()}>
            <Text style={styles.link}>登出</Text>
          </Pressable>
        </View>
      ) : null}
      {signedIn ? (
        <Link href="/profile" asChild>
          <Pressable>
            <Text style={styles.link}>會員資料（稱呼、電話、地址）</Text>
          </Pressable>
        </Link>
      ) : null}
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
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  signedIn: { fontWeight: "700" },
  link: { fontWeight: "800", color: "#2346d6" },
  error: { color: "#9f1239", fontWeight: "700" },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
});
