import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/lib/session";

export default function LoginScreen() {
  const router = useRouter();
  const session = useSession();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function demo() {
    setPending(true);
    setError(null);
    try {
      await session.continueAsDemoCustomer();
      router.replace("/orders");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "無法進入示範。");
    } finally {
      setPending(false);
    }
  }

  async function google() {
    setPending(true);
    setError(null);
    try {
      await session.signInWithGoogle();
      router.replace("/profile");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "登入失敗。");
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.page}>
      <Text style={styles.title}>登入</Text>
      {!session.ready && !session.configError ? <Text>正在讀取後端…</Text> : null}
      {session.config?.demoMode ? (
        <>
          <Text style={styles.body}>Supabase 還沒設定。這顆按鈕只會在這支手機上記下「示範顧客」，並請後端用示範身分。不必提供服務金鑰。</Text>
          <Pressable style={styles.primary} disabled={pending} onPress={() => void demo()}>
            <Text style={styles.primaryText}>{pending ? "進入中…" : "以顧客身分繼續"}</Text>
          </Pressable>
        </>
      ) : session.config ? (
        <>
          <Text style={styles.body}>
            使用與網頁相同的 Google 建立會員或登入。建立後請到會員資料頁填寫稱呼、電話和地址。也可以先下單，不註冊也能下單。
          </Text>
          <Pressable style={styles.primary} disabled={pending} onPress={() => void google()}>
            <Text style={styles.primaryText}>{pending ? "登入中…" : "使用 Google 建立或登入"}</Text>
          </Pressable>
        </>
      ) : null}
      {session.configError ? <Text style={styles.error}>{session.configError}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20, gap: 14 },
  title: { fontSize: 32, fontWeight: "900" },
  body: { fontSize: 16, lineHeight: 24 },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  error: { color: "#9f1239", fontWeight: "700" },
});
