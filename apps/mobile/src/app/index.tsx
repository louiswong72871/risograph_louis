import { useRef } from "react";
import { Image } from "expo-image";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action, s } from "@/components/studio";
import { useSession } from "@/lib/session";

const sections = ["認識孔版", "印件選集", "如何下單"];
const steps = [
  ["印刷規格", "選尺寸、墨色和印量，比較 10、50 或 100 張的報價。"],
  ["準備稿件", "登入會員，選擇要印刷的檔案。"],
  ["安排交收", "選擇交收方式，填寫日期和時間。"],
  ["確認訂單", "核對規格、稿件和總額，建立訂單後可到明細付款。"],
];
const prints = [
  { image: require("../../assets/images/print-tram.webp"), name: "城市電車海報" },
  { image: require("../../assets/images/print-flowers.webp"), name: "花卉插畫小卡" },
];

function Copy({ children }: { children: React.ReactNode }) {
  return <SafeAreaView edges={["left", "right"]} style={home.copy}>{children}</SafeAreaView>;
}

export default function HomeScreen() {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef([0, 0, 0]);
  const session = useSession();
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: "#fffaf2" }}>
      <ScrollView ref={scroll} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: 20 }}>
        <Copy>
          <Text style={s.label}>RISOGRAPH   /   孔版印刷</Text>
          <Text accessibilityRole="header" style={[s.title, home.title]}>{session.studioName}</Text>
          <Text style={s.body}>{session.studioTagline}</Text>
          <Text style={s.body}>{session.homeIntro.trim() || "我們用孔版印刷製作小量海報、小誌和卡片。"}</Text>
          <Action href="/orders/new" label="開始下單" />
          <View style={s.row}>
            {sections.map((label, i) => (
              <Text key={label} accessibilityRole="button" style={home.jump}
                onPress={() => scroll.current?.scrollTo({ y: offsets.current[i], animated: true })}>{label} ↓</Text>
            ))}
          </View>
          {session.configError && <Text role="alert">{session.configError}</Text>}
        </Copy>
        <Image source={require("../../assets/images/prints-table.webp")} style={home.image} contentFit="cover"
          accessible accessibilityLabel="工作桌上的小誌與孔版印件" />
        <View onLayout={event => { offsets.current[0] = event.nativeEvent.layout.y; }}>
          <View style={{ backgroundColor: "#ff48b0" }}>
            <Copy>
              <Text accessibilityRole="header" style={home.heading}>專色逐層疊印</Text>
              <Text style={s.body}>一張雙色海報要印兩次。先把圖像按墨色分開，每色各製一張孔版，再讓同一張紙逐次過機。兩色交疊的地方，會印出新的色調。</Text>
              <Text style={s.body}>八種專色中，每件印品可選一至三色。多色稿件請按墨色分版，讓各版的圖像位置對齊。</Text>
            </Copy>
          </View>
          <Image source={require("../../assets/images/drum-separation.webp")} style={home.image}
            contentFit="cover" accessible accessibilityLabel="色鼓與逐色分版示意圖" />
          <Copy>
            <Text accessibilityRole="header" style={home.heading}>紙張與尺寸</Text>
            <Text style={s.body}>從 A6 小卡、A5 小誌到 A4 傳單和 A3 海報，也可自訂尺寸。請按成品尺寸製稿，讓重要文字和圖像離裁切線留一點空間。</Text>
          </Copy>
        </View>
        <View onLayout={event => { offsets.current[1] = event.nativeEvent.layout.y; }}>
          <Copy><Text accessibilityRole="header" style={home.heading}>印件選集</Text></Copy>
          {prints.map(({ image, name }) => (
            <View key={name}>
              <Image source={image} style={home.image} contentFit="cover" accessible accessibilityLabel={name} />
              <Text style={home.caption}>{name}</Text>
            </View>
          ))}
        </View>
        <View onLayout={event => { offsets.current[2] = event.nativeEvent.layout.y; }}>
          <Copy>
            <Text accessibilityRole="header" style={home.heading}>如何下單</Text>
            {steps.map(([title, detail], i) => (
              <View accessible key={title} accessibilityLabel={`第${i + 1}步，${title}。${detail}`} style={home.step}>
                <View style={{ alignItems: "center", width: 52 }}>
                  <Text style={home.number}>0{i + 1}</Text>
                  {i < steps.length - 1 && <View style={{ width: 2, backgroundColor: "#0078bf", flex: 1, marginTop: 8 }} />}
                </View>
                <View style={{ flex: 1, gap: 4, paddingBottom: 12 }}>
                  <Text style={{ fontSize: 20, fontWeight: "900" }}>{title}</Text>
                  <Text style={s.body}>{detail}</Text>
                </View>
              </View>
            ))}
            <Action href="/orders/new" label="試算印費" />
          </Copy>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const home = StyleSheet.create({
  step: { flexDirection: "row", gap: 16 },
  number: { fontSize: 32, lineHeight: 40, fontWeight: "900", color: "#0078bf",
    textShadowColor: "#ff48b0", textShadowOffset: { width: 2, height: 2 } },
  copy: { paddingHorizontal: 22, paddingVertical: 24, gap: 12 },
  title: { fontSize: 43, textShadowColor: "#ff48b0", textShadowOffset: { width: 2, height: 2 } },
  heading: { fontSize: 29, fontWeight: "900", letterSpacing: -0.6 },
  image: { width: "100%", aspectRatio: 1 },
  caption: { textAlign: "center", paddingVertical: 14, fontWeight: "700" },
  jump: { flex: 1, paddingVertical: 12, textAlign: "center", fontSize: 14, fontWeight: "800" },
});
