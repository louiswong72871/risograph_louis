import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { api } from "@/lib/api";
import { authHeaders, useSession } from "@/lib/session";
import { formatHkd, type OrderablePaperSize } from "@/lib/types";

const INK_COLORS = [
  { id: "black", name: "黑" },
  { id: "pink", name: "螢光粉" },
  { id: "blue", name: "藍" },
  { id: "yellow", name: "黃" },
  { id: "green", name: "綠" },
  { id: "red", name: "亮紅" },
  { id: "orange", name: "橙" },
  { id: "purple", name: "紫" },
] as const;
const MAX_INK_COLORS = 3;

const PAPERS: { size: OrderablePaperSize; label: string; source: number; alt: string }[] = [
  { size: "A3", label: "A3", source: require("../../../assets/paper-sizes/paper-a3.webp"), alt: "母版上的一張 A3" },
  { size: "A4", label: "A4", source: require("../../../assets/paper-sizes/paper-a4.webp"), alt: "並排的兩張 A4" },
  { size: "A5", label: "A5", source: require("../../../assets/paper-sizes/paper-a5.webp"), alt: "四張 A5" },
  { size: "A6", label: "A6", source: require("../../../assets/paper-sizes/paper-a6.webp"), alt: "八張 A6" },
  {
    size: "custom",
    label: "自訂",
    source: require("../../../assets/paper-sizes/paper-custom.webp"),
    alt: "自訂矩形，標著寬高與問號毫米",
  },
];

export default function NewOrderScreen() {
  const router = useRouter();
  const session = useSession();
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [selectedColors, setSelectedColors] = useState<string[]>(["black"]);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const inkColorCount = selectedColors.length;
  const [copyQuantity, setCopyQuantity] = useState("50");
  const [file, setFile] = useState<{ name: string; mime: string; size: number; uri: string } | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signedIn = Boolean(session.accessToken || session.demoRole);

  useEffect(() => {
    if (!signedIn) return;
    const handle = setTimeout(() => {
      void api<{ quote?: { revenueCents: number }; error?: string }>("/api/pricing/quote", {
        method: "POST",
        body: {
          paperSize,
          inkColorCount,
          copyQuantity: Number(copyQuantity),
          ...customFields(paperSize, customWidth, customHeight),
        },
        ...authHeaders(session),
      })
        .then((body) => setPrice(body.quote ? formatHkd(body.quote.revenueCents) : null))
        .catch((caught: unknown) => setPrice(caught instanceof Error ? caught.message : "無法計價"));
    }, 200);
    return () => clearTimeout(handle);
  }, [signedIn, session, paperSize, customWidth, customHeight, inkColorCount, copyQuantity]);

  function toggleColor(id: string) {
    if (selectedColors.includes(id)) {
      setColorMessage(null);
      setSelectedColors(selectedColors.filter((color) => color !== id));
      return;
    }
    if (selectedColors.length >= MAX_INK_COLORS) {
      setColorMessage("最多三色。");
      return;
    }
    setColorMessage(null);
    setSelectedColors([...selectedColors, id]);
  }

  async function pickFile() {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/png", "image/jpeg"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setFile({
      name: asset.name,
      mime: asset.mimeType || mimeFromName(asset.name),
      size: asset.size ?? 0,
      uri: asset.uri,
    });
  }

  async function submit() {
    if (!signedIn) {
      router.push("/login");
      return;
    }
    if (inkColorCount < 1 || inkColorCount > MAX_INK_COLORS) {
      setError("請選 1 到 3 色。");
      return;
    }
    if (!file) {
      setError("請選擇 PDF、PNG 或 JPG。");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const presign = await api<{
        objectKey: string;
        uploadUrl: string | null;
        headers: Record<string, string>;
      }>("/api/uploads/presign", {
        method: "POST",
        body: { fileName: file.name, contentType: file.mime, sizeBytes: file.size },
        ...authHeaders(session),
      });
      if (presign.uploadUrl) {
        const blob = await (await fetch(file.uri)).blob();
        const uploaded = await fetch(presign.uploadUrl, {
          method: "PUT",
          headers: presign.headers,
          body: blob,
        });
        if (!uploaded.ok) throw new Error("檔案上傳到 R2 失敗。");
      }
      const created = await api<{ order: { id: string } }>("/api/orders", {
        method: "POST",
        body: {
          paperSize,
          ...customFields(paperSize, customWidth, customHeight),
          inkColorCount,
          inkColorIds: selectedColors,
          copyQuantity: Number(copyQuantity),
          fileName: file.name,
          contentType: file.mime,
          sizeBytes: file.size,
          objectKey: presign.objectKey,
        },
        ...authHeaders(session),
      });
      const checkout = await api<{ url: string | null; demo: boolean }>("/api/checkout", {
        method: "POST",
        body: { orderId: created.order.id },
        ...authHeaders(session),
      });
      if (checkout.url) {
        await WebBrowser.openBrowserAsync(checkout.url);
      }
      router.replace(`/orders/${created.order.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "送出失敗。");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>建立印單</Text>
      <Text>售價由後端計算。實體商品的 Stripe 結帳會開在瀏覽器。</Text>
      {!signedIn ? <Text style={styles.error}>請先登入再送出。</Text> : null}
      <Text style={styles.label}>紙張</Text>
      <View style={styles.row}>
        {PAPERS.map((item) => {
          const selected = paperSize === item.size;
          return (
            <Pressable
              key={item.size}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[styles.paperCard, selected && styles.chipOn]}
              onPress={() => setPaperSize(item.size)}
            >
              <Image source={item.source} accessibilityLabel={item.alt} contentFit="contain" style={styles.paperImage} />
              <Text style={[styles.paperLabel, selected && styles.chipOnText]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {paperSize === "custom" ? (
        <View style={styles.row}>
          <View style={styles.customField}>
            <Text style={styles.label}>寬（mm）</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={customWidth}
              onChangeText={setCustomWidth}
            />
          </View>
          <View style={styles.customField}>
            <Text style={styles.label}>高（mm）</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={customHeight}
              onChangeText={setCustomHeight}
            />
          </View>
        </View>
      ) : null}
      <Text style={styles.label}>墨色（最多三色）</Text>
      <View style={styles.row}>
        {INK_COLORS.map((color) => {
          const selected = selectedColors.includes(color.id);
          return (
            <Pressable
              key={color.id}
              style={[styles.chip, selected && styles.chipOn]}
              onPress={() => toggleColor(color.id)}
            >
              <Text style={selected ? styles.chipOnText : undefined}>{color.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {colorMessage ? <Text style={styles.error}>{colorMessage}</Text> : null}
      <Text style={styles.label}>印量（10–500）</Text>
      <TextInput style={styles.input} keyboardType="number-pad" value={copyQuantity} onChangeText={setCopyQuantity} />
      <Pressable style={styles.secondary} onPress={() => void pickFile()}>
        <Text style={styles.secondaryText}>{file ? file.name : "選擇稿件"}</Text>
      </Pressable>
      <Text style={styles.price}>{price ? `應付 ${price}` : "正在詢價…"}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.primary} disabled={submitting} onPress={() => void submit()}>
        <Text style={styles.primaryText}>{submitting ? "送出中…" : "建立訂單並付款"}</Text>
      </Pressable>
    </ScrollView>
  );
}

function customFields(
  paperSize: OrderablePaperSize,
  widthMm: string,
  heightMm: string,
): { widthMm?: string; heightMm?: string } {
  if (paperSize !== "custom") return {};
  return { widthMm, heightMm };
}

function mimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 10 },
  title: { fontSize: 28, fontWeight: "900" },
  label: { fontWeight: "800", marginTop: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  paperCard: {
    width: 104,
    borderWidth: 2,
    borderColor: "#1a1612",
    backgroundColor: "#fffaf2",
    padding: 6,
    gap: 4,
  },
  paperImage: { width: "100%", height: 72 },
  paperLabel: { fontWeight: "800", textAlign: "center", fontSize: 12 },
  customField: { flexGrow: 1, flexBasis: 120, gap: 4 },
  chip: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: "#e23b6a" },
  chipOnText: { color: "#fffaf2", fontWeight: "800" },
  input: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 10 },
  price: { fontSize: 20, fontWeight: "900" },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
  error: { color: "#9f1239", fontWeight: "700" },
});
