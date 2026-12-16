import { Pressable, ScrollView, Text } from "react-native";
import MemberForm from "@/components/member-form";
import { Action, s } from "@/components/studio";
import { useSession } from "@/lib/session";

export default function MemberScreen() {
  const session = useSession();
  if (session.ready && !session.accessToken && !session.demoRole) return <MemberForm embedded />;
  return <ScrollView contentContainerStyle={s.page}>
    <Text style={s.label}>{session.studioName}</Text>
    {!session.ready ? <Text>正在確認登入狀態…</Text> :
      <>
        <Text style={s.body}>{session.email ?? "會員"}</Text>
        <Action href="/orders" label="我的訂單" />
        <Action href="/profile" label="個人資料與地址" />

        <Pressable accessibilityRole="button" onPress={() => void session.signOut()} style={{ paddingVertical: 16 }}>
          <Text style={[s.body, { textDecorationLine: "underline" }]}>登出</Text>
        </Pressable>
      </>}
    {session.configError && <Text role="alert">{session.configError}</Text>}
  </ScrollView>;
}
