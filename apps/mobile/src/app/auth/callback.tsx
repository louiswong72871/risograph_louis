import AsyncStorage from "@react-native-async-storage/async-storage";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { draftKey, readDraft } from "@/lib/order-draft";
import { validateNewPassword } from "@/lib/member-login";
import { finishLogin, updatePassword, useSession } from "@/lib/session";

export default function AuthCallbackScreen() {
  const router = useRouter();
  const { ready, userId } = useSession();
  const { code, sb_flow_id, error } = useLocalSearchParams<{ code?: string; sb_flow_id?: string; error?: string }>();
  const [owner, setOwner] = useState<string | null>(null);
  const [complete, setComplete] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ready) return;
    if (error || typeof code !== "string" || !code) return setFailed(true);
    let active = true;
    finishLogin(code, sb_flow_id).then(id => { if (active) { if (id) setOwner(id); else setComplete(true); } })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [ready, code, sb_flow_id, error]);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setExpired(true), 15000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!complete || !userId) return;
    let active = true;
    AsyncStorage.getItem(draftKey).catch(() => null).then(raw => {
      if (!active) return;
      if (readDraft(raw)) router.dismissTo("/orders/new");
      else router.replace("/member");
    });
    return () => { active = false; };
  }, [complete, userId, router]);
  if (owner && owner === userId) return <ResetForm owner={owner} />;
  if (failed || expired) return <View style={{ padding: 20, gap: 20 }}>
    <Text>連結已失效或未能完成驗證。請在原來的手機開啟最新連結，或返回登入頁重新申請。</Text>
    <Link replace href="/login">返回登入</Link>
  </View>;
  return <View style={{ padding: 20 }}><Text>正在確認登入狀態…</Text></View>;
}

function ResetForm({ owner }: { owner: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    const invalid = validateNewPassword(password, confirm);
    if (invalid) return setError(invalid);
    setPending(true);
    setError("");
    try {
      await updatePassword(password, owner);
      router.replace("/login?updated=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "未能更新密碼，請稍後再試。");
    } finally { setPending(false); }
  }
  return <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 14 }}>
    <Text style={{ fontWeight: "900", fontSize: 30 }}>設定新密碼</Text>
    <Text>新密碼（8 至 72 個字元）</Text>
    <TextInput accessibilityLabel="新密碼" secureTextEntry autoComplete="new-password" editable={!pending}
      value={password} onChangeText={setPassword} style={{ borderWidth: 2, padding: 12 }} />
    <Text>確認新密碼</Text>
    <TextInput accessibilityLabel="確認新密碼" secureTextEntry autoComplete="new-password" editable={!pending}
      value={confirm} onChangeText={setConfirm} style={{ borderWidth: 2, padding: 12 }} />
    {!!error && <Text accessibilityRole="alert" style={{ color: "#9f1239" }}>{error}</Text>}
    <Pressable accessibilityRole="button" disabled={pending} onPress={() => void save()} style={{ padding: 15, backgroundColor: "#ff48b0" }}>
      <Text style={{ textAlign: "center", fontWeight: "800" }}>{pending ? "更新中…" : "儲存新密碼"}</Text>
    </Pressable>
  </ScrollView>;
}
