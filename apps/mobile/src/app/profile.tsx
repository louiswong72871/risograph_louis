import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { api } from "@/lib/api";
import { authHeaders, useSession } from "@/lib/session";

export default function ProfileScreen() {
  const router = useRouter();
  const session = useSession();
  const signedIn = Boolean(session.accessToken || session.demoRole);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!session.ready) return;
    if (!signedIn) {
      router.replace("/login");
      return;
    }
    let cancelled = false;
    api<{
      user?: { email?: string | null; displayName?: string; phone?: string | null; address?: string | null };
    }>("/api/me", authHeaders(session))
      .then((body) => {
        if (cancelled || !body.user) return;
        setEmail(body.user.email ?? session.email);
        setDisplayName(body.user.displayName ?? "");
        setPhone(body.user.phone ?? "");
        setAddress(body.user.address ?? "");
      })
      .catch((caught: unknown) => {
        if (!cancelled) setMessage(caught instanceof Error ? caught.message : "無法讀取資料。");
      });
    return () => {
      cancelled = true;
    };
  }, [session, signedIn, router]);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      await api("/api/me", {
        method: "PATCH",
        body: { displayName, phone, address },
        ...authHeaders(session),
      });
      setMessage("已儲存稱呼、電話和地址。");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "無法更新資料。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>會員資料</Text>
      {email ? <Text>{email}</Text> : null}
      <Text style={styles.label}>稱呼</Text>
      <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} />
      <Text style={styles.label}>電話</Text>
      <TextInput style={styles.input} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
      <Text style={styles.label}>地址</Text>
      <TextInput style={styles.input} value={address} onChangeText={setAddress} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <Pressable style={styles.primary} disabled={saving} onPress={() => void save()}>
        <Text style={styles.primaryText}>{saving ? "儲存中…" : "儲存資料"}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 10 },
  title: { fontSize: 28, fontWeight: "900" },
  label: { fontWeight: "800", marginTop: 6 },
  input: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 10 },
  message: { fontWeight: "700" },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
});
