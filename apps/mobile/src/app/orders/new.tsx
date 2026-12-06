import * as DocumentPicker from "expo-document-picker";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { api, requestAuthHeaders, resolveCheckoutBrowserUrl, resolveUploadUrl } from "@/lib/api";
import { FulfillAtPicker } from "@/lib/fulfill-at-picker";
import { formatHongKongDateTime, parseFulfillAt } from "@/lib/fulfill-time";
import { rememberGuestOrderToken } from "@/lib/guest-access";
import { INK_COLORS } from "@/lib/ink-colors";
import { authHeaders, useSession } from "@/lib/session";
import {
  formatHkd,
  fulfillmentMethodLabel,
  PICKUP_EXAMPLE_ADDRESS,
  type CheckoutMethod,
  type CheckoutResponse,
  type FulfillmentMethod,
  type OrderablePaperSize,
} from "@/lib/types";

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
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [selectedColors, setSelectedColors] = useState<string[]>(["black"]);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const inkColorCount = selectedColors.length;
  const [copyQuantity, setCopyQuantity] = useState("50");
  const [file, setFile] = useState<{ name: string; mime: string; size: number; uri: string } | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [fulfillAddress, setFulfillAddress] = useState("");
  const [fulfillAddressEdited, setFulfillAddressEdited] = useState(false);
  const [fulfillAtLocal, setFulfillAtLocal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signedIn = Boolean(session.accessToken || session.demoRole);
  const paymeReady = Boolean(session.config?.integrations.payme);
  const parsedFulfillAt = parseFulfillAt(fulfillAtLocal);

  useEffect(() => {
    if (!signedIn || fulfillAddressEdited) return;
    let cancelled = false;
    api<{ user?: { address?: string | null } }>("/api/me", { ...authHeaders(session) })
      .then((body) => {
        const stored = body.user?.address?.trim();
        if (!cancelled && stored) setFulfillAddress(stored);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [signedIn, session, fulfillAddressEdited]);

  useEffect(() => {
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
        .then((body) => {
          setPrice(body.quote ? formatHkd(body.quote.revenueCents) : null);
          setQuoteError(null);
        })
        .catch((caught: unknown) => {
          setPrice(null);
          setQuoteError(caught instanceof Error ? caught.message : "無法計價");
        });
    }, 200);
    return () => clearTimeout(handle);
  }, [session, paperSize, customWidth, customHeight, inkColorCount, copyQuantity]);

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
    if (method === "payme" && !paymeReady) {
      setError("PayMe 尚未設定。不會把這張訂單標成已付款。");
      return;
    }
    if (inkColorCount < 1 || inkColorCount > MAX_INK_COLORS) {
      setError("請選 1 到 3 色。");
      return;
    }
    if (!file) {
      setError("請選擇稿件。");
      return;
    }
    if (!fulfillmentMethod) {
      setError("請選擇交收方式。");
      return;
    }
    if (fulfillmentMethod === "meetup" && !fulfillAddress.trim()) {
      setError("請填寫面交地址。");
      return;
    }
    const fulfillAt = parseFulfillAt(fulfillAtLocal);
    if (!fulfillAt.ok) {
      setError(fulfillAt.error);
      return;
    }
    if (!signedIn && (!guestName.trim() || !guestEmail.trim() || !guestPhone.trim())) {
      setError("未註冊下單請填寫稱呼、電郵和電話，方便通知。");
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
      const uploadTarget = resolveUploadUrl(presign.uploadUrl);
      if (uploadTarget) {
        const blob = await (await fetch(file.uri)).blob();
        const headers: Record<string, string> = { ...presign.headers };
        if (uploadTarget.attachAuth) {
          Object.assign(headers, requestAuthHeaders(authHeaders(session)));
        }
        const uploaded = await fetch(uploadTarget.url, {
          method: "PUT",
          headers,
          body: blob,
        });
        if (!uploaded.ok) throw new Error("檔案上傳失敗。");
      }
      const created = await api<{ order: { id: string }; guestAccessToken?: string }>("/api/orders", {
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
          fulfillmentMethod,
          fulfillAddress: fulfillmentMethod === "meetup" ? fulfillAddress.trim() : null,
          fulfillAt: fulfillAt.iso,
          ...(signedIn
            ? {}
            : { guestName: guestName.trim(), guestEmail: guestEmail.trim(), guestPhone: guestPhone.trim() }),
        },
        ...authHeaders(session),
      });
      if (created.guestAccessToken) rememberGuestOrderToken(created.order.id, created.guestAccessToken);
      const checkout = await api<CheckoutResponse>("/api/checkout", {
        method: "POST",
        body: { orderId: created.order.id, method },
        ...authHeaders(session),
        guestOrderToken: created.guestAccessToken ?? null,
      });
      const browserUrl = resolveCheckoutBrowserUrl(checkout);
      if (browserUrl) {
        await WebBrowser.openBrowserAsync(browserUrl);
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
      {!signedIn ? (
        <View style={{ gap: 8 }}>
          <Text>
            還沒有帳號的話，建議先建立會員，之後可以查看自己的訂單。也可以不註冊，只為這張訂單留下稱呼、電郵和電話，方便通知。這不是帳號，之後不能用來查單。
          </Text>
          <Link href="/login" asChild>
            <Pressable>
              <Text style={styles.link}>建立會員或登入</Text>
            </Pressable>
          </Link>
          <Text style={styles.label}>稱呼</Text>
          <TextInput style={styles.input} value={guestName} onChangeText={setGuestName} />
          <Text style={styles.label}>電郵</Text>
          <TextInput
            style={styles.input}
            autoCapitalize="none"
            keyboardType="email-address"
            value={guestEmail}
            onChangeText={setGuestEmail}
          />
          <Text style={styles.label}>電話</Text>
          <TextInput style={styles.input} keyboardType="phone-pad" value={guestPhone} onChangeText={setGuestPhone} />
        </View>
      ) : null}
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
      <Text style={styles.label}>墨色</Text>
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
      <Text style={styles.label}>印量</Text>
      <TextInput style={styles.input} keyboardType="number-pad" value={copyQuantity} onChangeText={setCopyQuantity} />
      <Pressable style={styles.secondary} onPress={() => void pickFile()}>
        <Text style={styles.secondaryText}>{file ? file.name : "選擇稿件"}</Text>
      </Pressable>
      <Text style={styles.label}>交收</Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.chip, fulfillmentMethod === "pickup" && styles.chipOn]}
          onPress={() => setFulfillmentMethod("pickup")}
        >
          <Text style={fulfillmentMethod === "pickup" ? styles.chipOnText : undefined}>到店自取</Text>
        </Pressable>
        <Pressable
          style={[styles.chip, fulfillmentMethod === "meetup" && styles.chipOn]}
          onPress={() => setFulfillmentMethod("meetup")}
        >
          <Text style={fulfillmentMethod === "meetup" ? styles.chipOnText : undefined}>面交</Text>
        </Pressable>
      </View>
      {fulfillmentMethod === "pickup" ? <Text>{PICKUP_EXAMPLE_ADDRESS}</Text> : null}
      {fulfillmentMethod === "meetup" ? (
        <View>
          <Text style={styles.label}>面交地址</Text>
          <TextInput
            style={styles.input}
            value={fulfillAddress}
            onChangeText={(value) => {
              setFulfillAddressEdited(true);
              setFulfillAddress(value);
            }}
          />
        </View>
      ) : null}
      <FulfillAtPicker valueLocal={fulfillAtLocal} onChangeLocal={setFulfillAtLocal} />
      <Text style={styles.label}>付款方式</Text>
      <View style={styles.row}>
        <Pressable
          style={[styles.chip, method === "stripe" && styles.chipOn]}
          onPress={() => setMethod("stripe")}
        >
          <Text style={method === "stripe" ? styles.chipOnText : undefined}>Stripe</Text>
        </Pressable>
        <Pressable
          style={[styles.chip, method === "payme" && styles.chipOn]}
          disabled={!paymeReady}
          onPress={() => paymeReady && setMethod("payme")}
        >
          <Text style={method === "payme" ? styles.chipOnText : undefined}>
            {paymeReady ? "PayMe" : "PayMe 待設定"}
          </Text>
        </Pressable>
      </View>
      <Text>
        交收
        {fulfillmentMethod ? ` ${fulfillmentMethodLabel(fulfillmentMethod)}` : " 未選"}
        {fulfillmentMethod === "meetup" && fulfillAddress.trim() ? ` · ${fulfillAddress.trim()}` : ""}
        {parsedFulfillAt.ok && formatHongKongDateTime(parsedFulfillAt.iso)
          ? ` · ${formatHongKongDateTime(parsedFulfillAt.iso)}`
          : " · 未選時間"}
      </Text>
      <Text style={styles.price}>{price ? `應付 ${price}` : quoteError ? "" : "正在詢價…"}</Text>
      {quoteError ? <Text style={styles.error}>{quoteError}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        style={styles.primary}
        disabled={submitting || (method === "payme" && !paymeReady)}
        onPress={() => void submit()}
      >
        <Text style={styles.primaryText}>{submitLabel(submitting, method, paymeReady)}</Text>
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

function submitLabel(submitting: boolean, method: CheckoutMethod, paymeReady: boolean): string {
  if (submitting) return "送出中…";
  switch (method) {
    case "payme":
      return paymeReady ? "建立訂單並前往 PayMe" : "待設定";
    case "stripe":
      return "建立訂單並付款";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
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
  link: { fontWeight: "800", color: "#2346d6" },
  error: { color: "#9f1239", fontWeight: "700" },
});
