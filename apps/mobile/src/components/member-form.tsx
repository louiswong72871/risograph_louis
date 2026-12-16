import { ACTION_BLUE } from "@/lib/brand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { draftKey, readDraft } from "@/lib/order-draft";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useState } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { validate, type Action } from "@/lib/member-login";
import { expoGo, requestReset, useSession } from "@/lib/session";

export default function MemberForm({ embedded = false }: { embedded?: boolean }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { from, updated } = useLocalSearchParams<{ from?: string; updated?: string }>();
  const [resend, setResend] = useState(false);
  const [forgot, setForgot] = useState(false);
  const session = useSession();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(updated === "1" ? "密碼已更新，請使用新密碼登入。" : "");

  function changeMode(next: boolean) {
    setResend(false);
    setForgot(false);
    setRegister(next);
    setPassword("");
    setConfirm("");
    setError("");
    setNotice("");
  }

  async function reset() {
    setError("");
    setNotice("");
    setPending(true);
    try {
      if (expoGo) {
        await Linking.openURL("https://risograph-louis.vercel.app/login?mode=forgot");
        setNotice("請在網站選「忘記密碼」，使用同一瀏覽器開啟電郵連結，完成後回到 App 登入。");
        return;
      }
      const invalid = validate("resend", email, "", "");
      if (invalid) return setError(invalid);
      await requestReset(email);
      setNotice("若此電郵可重設密碼，請在這部手機開啟最新重設信的連結。");
    } catch {
      setError("未能開始重設密碼，請檢查網絡或稍後再試。");
    } finally { setPending(false); }
  }

  async function submit(action: Action | "google" | "demo") {
    if (pending) return;
    setNotice("");
    setError("");
    setPending(true);
    try {
      const resume = from === "order" || !!readDraft(await AsyncStorage.getItem(draftKey).catch(() => null));
      if (action === "demo") await session.continueAsDemoCustomer();
      else if (action === "google") await session.signInWithGoogle();
      else {
        const invalid = validate(action, email, password, confirm);
        if (invalid) return setError(invalid);
        await session.emailAuth(action, email, password);
        if (action !== "login") {
          changeMode(false);
          setResend(true);
          setNotice("如需驗證，請查看收件匣及垃圾郵件。點擊最新驗證信的連結後，如未自動返回，請回到 App 登入。");
          return;
        }
      }
      if (!navigation.isFocused()) return;
      changeMode(false);
      if (resume && embedded) router.navigate("/orders/new");
      else if (resume) router.dismissTo("/orders/new");
      else if (!embedded) router.replace("/member");
    } catch (err) {
      if (err instanceof Error && err.name === "UnconfirmedEmail") setResend(true);
      setError(err instanceof Error ? err.message : "未能完成，請重試。");
    } finally {
      setPending(false);
    }
  }

  return <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
    <Text style={s.title}>{forgot ? "重設密碼" : register ? "註冊會員" : "會員登入"}</Text>
    {!session.ready ? <Text>正在讀取會員服務…</Text> : session.config?.demoMode ?
      <Pressable accessibilityRole="button" disabled={pending} style={s.primary} onPress={() => void submit("demo")}>
        <Text style={s.label}>以試用帳戶繼續</Text>
      </Pressable> : session.config ? <>
      <TextInput style={s.input} placeholder="電郵地址" placeholderTextColor="#655f58" accessibilityLabel="電郵地址" keyboardType="email-address" autoComplete="email"
        autoCapitalize="none" autoCorrect={false} editable={!pending} value={email} onChangeText={value => { setEmail(value); setResend(false); setError(""); setNotice(""); }}/>
      {!forgot && <>
      <TextInput placeholder={register ? "密碼（8 至 72 個字元）" : "密碼"} placeholderTextColor="#655f58" accessibilityLabel="密碼" style={s.input} secureTextEntry autoComplete={register ? "new-password" : "current-password"}
        editable={!pending} value={password} onChangeText={setPassword}/>
      {register && <>
          <TextInput placeholder="再次輸入密碼" placeholderTextColor="#655f58" accessibilityLabel="再次輸入密碼" style={s.input} secureTextEntry autoComplete="new-password"
          editable={!pending} value={confirm} onChangeText={setConfirm}/>
      </>}
      </>}
      {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={s.body}>{notice}</Text>}
      <Pressable accessibilityRole="button" disabled={pending} style={s.primary} onPress={() => forgot ? void reset() : void submit(register ? "register" : "login")}>
        <Text style={s.label}>{pending ? "處理中…" : forgot ? "寄出重設連結" : register ? "註冊並寄送驗證信" : "登入"}</Text>
      </Pressable>
      {!forgot && !register ? <>
        {!expoGo && <Pressable accessibilityRole="button" disabled={pending} style={[s.input, s.google]} onPress={() => void submit("google")}>
          <Image accessible={false} source={require("../../assets/images/google-mark.png")} style={{ width: 20, height: 20 }} />
          <Text style={s.label}>使用 Google 登入</Text>
        </Pressable>}
        {resend && <Pressable accessibilityRole="button" disabled={pending} onPress={() => void submit("resend")}>
          <Text style={s.link}>重寄驗證信</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" disabled={pending} onPress={() => { changeMode(false); if (expoGo) void reset(); else setForgot(true); }}>
          <Text style={s.link}>忘記密碼</Text>
        </Pressable>
        <Text style={s.question}>尚未成為會員？</Text>
        <Pressable accessibilityRole="button" disabled={pending} style={s.signup} onPress={() => changeMode(true)}>
          <Text style={[s.label, { color: "#fffaf2" }]}>註冊會員</Text>
        </Pressable>
      </> : <Pressable accessibilityRole="button" disabled={pending} onPress={() => changeMode(false)}>
        <Text style={s.link}>返回登入</Text>
      </Pressable>}
    </> : <Pressable onPress={() => void session.refresh()}><Text style={s.link}>重新連線</Text></Pressable>}
    {!!session.configError && <Text accessibilityRole="alert" style={s.error}>{session.configError}</Text>}
  </ScrollView>;
}

const s = StyleSheet.create({
  google: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  page: { width: "100%", maxWidth: 490, alignSelf: "center", paddingTop: 34, paddingHorizontal: 24, gap: 12, paddingBottom: 60 },
  title: { marginBottom: 16, textAlign: "center", textShadowColor: "#ff48b0", textShadowOffset: { width: 2, height: 2 }, fontSize: 36, fontWeight: "900" },
  body: { fontSize: 16, lineHeight: 24 },
  question: { textAlign: "center", fontSize: 16, fontWeight: "600", paddingTop: 22, borderTopWidth: 1, borderColor: "#b5aa99" },
  signup: { backgroundColor: ACTION_BLUE, padding: 15 },
  input: { backgroundColor: "#fffaf2", borderWidth: 2, padding: 12, fontSize: 16, minHeight: 48 },
  primary: { backgroundColor: "#ff48b0", padding: 15, marginTop: 8 },
  label: { textAlign: "center", fontWeight: "800", fontSize: 16 },
  link: { textAlign: "center", minHeight: 44, textDecorationLine: "underline", paddingVertical: 12, fontWeight: "700" },
  error: { color: "#9f1239", fontWeight: "700" },
});
