import * as DocumentPicker from "expo-document-picker";
import { Link, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { formatHongKongDateTime } from "../../../../web/src/lib/fulfill-time";
import { formatOrderRef } from "../../../../web/src/lib/order-ref";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { api, resolveCheckoutBrowserUrl } from "@/lib/api";
import { downloadArtworkFile, shareArtworkFile, viewArtworkFile } from "@/lib/artwork";
import { inkColorNames, inkColorsFromIds } from "@/lib/ink-colors";
import { guestOrderToken } from "@/lib/guest-access";
import { authHeaders, useSession } from "@/lib/session";
import {
  formatHkd,
  fulfillmentMethodLabel,
  hasArtworkName,
  isImageArtwork,
  orderFileName,
  paperSizeLabel,
  paymentNote,
  paymentStatusLabel,
  type CheckoutMethod,
  type CheckoutResponse,
  type Order,
  type OrderFileAccess,
} from "@/lib/types";

function orderAccess(session: Parameters<typeof authHeaders>[0], orderId?: string) {
  return { ...authHeaders(session), guestOrderToken: orderId ? guestOrderToken(orderId) : null };
}

const POLL_INTERVAL_MS = 2_000;
const POLL_LIMIT_MS = 30_000;

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  return <OrderDetails key={JSON.stringify([id, session.userId, session.demoRole])} id={id} />;
}

function OrderDetails({ id }: { id?: string }) {
  const router = useRouter();
  const session = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [fileInfo, setFileInfo] = useState<OrderFileAccess | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [waitingForPayment, setWaitingForPayment] = useState(false);
  const pollStarted = useRef<number | null>(null);
  const artworkLoadedFor = useRef<string | null>(null);
  const signedIn = Boolean(session.accessToken || session.demoRole);
  const paymeReady = Boolean(session.config?.integrations.payme);

  const loadArtwork = useCallback(
    async (orderId: string) => {
      if (artworkLoadedFor.current === orderId) return;
      artworkLoadedFor.current = orderId;
      try {
        const file = await api<OrderFileAccess>(`/api/orders/${orderId}/file`, orderAccess(session, orderId));
        setFileInfo(file);
        setFileError(file.hasStoredFile ? null : (file.message ?? null));
        if (file.hasStoredFile && file.contentPath && isImageArtwork(file.contentType)) {
          const preview = await downloadArtworkFile({
            orderId,
            contentPath: file.contentPath,
            fileName: file.fileName,
            contentType: file.contentType,
            ...orderAccess(session, orderId),
          });
          setPreviewUri(preview.uri);
        } else {
          setPreviewUri(null);
        }
      } catch (caught: unknown) {
        artworkLoadedFor.current = null;
        setFileInfo(null);
        setPreviewUri(null);
        setFileError(caught instanceof Error ? caught.message : "無法取得稿件資料。");
      }
    },
    [session],
  );

  const load = useCallback(
    async (options: { poll?: boolean } = {}) => {
      if (!session.ready || !id) return;
      if (!session.accessToken && !session.demoRole && !guestOrderToken(id)) {
        setError("請先登入，或使用剛才這張未註冊訂單的連結。");
        setOrder(null);
        setFileInfo(null);
        setPreviewUri(null);
        setFileError(null);
        artworkLoadedFor.current = null;
        return;
      }
      try {
        const body = await api<{ order: Order }>(`/api/orders/${id}`, orderAccess(session, id));
        setOrder(body.order);
        setError(null);
        void loadArtwork(id);
        if (options.poll && pollStarted.current != null && body.order.paymentStatus === "unpaid") {
          const elapsed = Date.now() - pollStarted.current;
          if (elapsed < POLL_LIMIT_MS) {
            setWaitingForPayment(true);
            return true;
          }
        }
        setWaitingForPayment(false);
        pollStarted.current = null;
      } catch (caught: unknown) {
        setWaitingForPayment(false);
        pollStarted.current = null;
        setError(caught instanceof Error ? caught.message : "讀取失敗。");
      }
      return false;
    },
    [session, id, loadArtwork],
  );

  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let cancelled = false;
      async function start() {
        const keepPolling = await load({ poll: pollStarted.current != null });
        if (cancelled || !keepPolling) return;
        timer = setTimeout(() => {
          void start();
        }, POLL_INTERVAL_MS);
      }
      void start();
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }, [load]),
  );

  async function continuePayment(method: CheckoutMethod) {
    if (!id) return;
    if (method === "payme" && !paymeReady) {
      setActionError("PayMe 暫時無法使用。");
      return;
    }
    setPaying(true);
    setActionError(null);
    try {
      const checkout = await api<CheckoutResponse>("/api/checkout", {
        method: "POST",
        body: { orderId: id, method },
        ...orderAccess(session, id),
      });
      const browserUrl = resolveCheckoutBrowserUrl(checkout);
      if (browserUrl) {
        pollStarted.current = Date.now();
        setWaitingForPayment(checkout.demo !== true);
        await WebBrowser.openBrowserAsync(browserUrl);
      } else if (checkout.demo) {
        setWaitingForPayment(false);
      }
      await load({ poll: pollStarted.current != null });
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "無法繼續付款。");
    } finally {
      setPaying(false);
    }
  }

  async function openArtwork(action: "view" | "share", colorId?: string) {
    if (!id || fileBusy) return;
    setFileBusy(true);
    setFileError(null);
    try {
      const artwork = colorId
        ? await api<OrderFileAccess>(`/api/orders/${id}/file?color=${encodeURIComponent(colorId)}`, orderAccess(session, id))
        : fileInfo;
      if (!artwork?.hasStoredFile || !artwork.contentPath) throw new Error("無法取得稿件。");
      const file = await downloadArtworkFile({
        orderId: colorId ? id + "-" + colorId : id,
        contentPath: artwork.contentPath,
        fileName: artwork.fileName,
        contentType: artwork.contentType,
        ...orderAccess(session, id),
      });
      if (action === "view") {
        await viewArtworkFile(file, artwork.contentType);
      } else {
        await shareArtworkFile(file);
      }
    } catch (caught) {
      setFileError(caught instanceof Error ? caught.message : "無法開啟稿件。");
    } finally {
      setFileBusy(false);
    }
  }

  async function uploadReceipt() {
    if (!order || paying) return;
    setPaying(true);
    setActionError(null);
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ["image/png", "image/jpeg"], copyToCacheDirectory: true });
      if (pick.canceled) return;
      const file = pick.assets[0];
      const form = new FormData();
      form.append("file", { uri: file.uri, name: file.name, type: file.mimeType ?? (/png$/i.test(file.name) ? "image/png" : "image/jpeg") } as unknown as Blob);
      const updated = await api<{ order: Order }>(`/api/orders/${order.id}/payment-proof`, {
        ...orderAccess(session, order.id), method: "POST", body: form,
      });
      setWaitingForPayment(false);
      setOrder(updated.order);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "無法上傳付款截圖。");
    } finally { setPaying(false); }
  }

  const canPay = !waitingForPayment && order && (order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme");
  const plates = order?.inkPlates?.filter(plate => plate.fileName) ?? [];
  const artworkLabel = order ? (hasArtworkName(order.fileName) ? order.fileName : "這張訂單沒有稿件。") : null;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {error ? (
        <View style={styles.card}>
          <Text style={styles.error}>{error}</Text>
          {!signedIn ? (
            <Pressable style={styles.primary} onPress={() => router.push("/login")}>
              <Text style={styles.primaryText}>前往登入</Text>
            </Pressable>
          ) : (
            <Pressable style={styles.secondary} onPress={() => void load()}>
              <Text style={styles.secondaryText}>重新整理</Text>
            </Pressable>
          )}
        </View>
      ) : null}
      {!order && !error ? <Text>正在讀取訂單…</Text> : null}
      {order ? (
        <View style={styles.card}>
          <Text style={styles.title}>{orderFileName(order.fileName)}</Text>
          {order.orderSeq ? <Text>訂單編號 {formatOrderRef(order.orderSeq)}</Text> : null}
          <OrderProgress order={order} />
          {waitingForPayment ? <Text style={styles.status}>正在等待入帳</Text> : null}
          <Text>
            {paperSizeLabel(order)} · {inkColorNames(order.inkColorIds, order.inkColorCount)} · {order.copyQuantity} 張
          </Text>
          {order.fulfillmentMethod ? (
            <Text>
              交收 {fulfillmentMethodLabel(order.fulfillmentMethod)}
              {order.fulfillAddress ? ` · ${order.fulfillAddress}` : ""}
            </Text>
          ) : null}
          {order.fulfillAt && <Text>{order.fulfillmentMethod === "mail" ? "預計寄出 " : "交收時間 "}{formatHongKongDateTime(order.fulfillAt)}</Text>}
          <InkSwatches colorIds={order.inkColorIds} />
          <Text>應付 {formatHkd(order.revenueCents)}</Text>
          {(order.contactEmail ?? order.customerEmail) ? <Text>訂單聯絡電郵 {order.contactEmail ?? order.customerEmail}</Text> : null}
          <Text style={styles.note}>如需補稿，請回覆訂單確認信並附上訂單編號。</Text>
          <Text style={styles.note}>{paymentNote(order.paymentStatus)}</Text>
          {canPay ? (
            <View style={styles.actions}>
              <Text>{order.paymentProofFileName && order.paymentStatus === "awaiting_payme" ? "已提交付款截圖，正在核對，毋須再次付款。" : "已用 PayMe 付款？可提交 PNG 或 JPG 截圖。"}</Text>
              <Pressable style={styles.secondary} disabled={paying} onPress={() => void uploadReceipt()}>
                <Text style={styles.secondaryText}>{order.paymentProofFileName && order.paymentStatus === "awaiting_payme" ? "更換付款截圖" : "上傳付款截圖"}</Text>
              </Pressable>
              {!order.paymentProofFileName || order.paymentStatus === "unpaid" ? (
                <Pressable style={styles.primary} disabled={paying} onPress={() => void continuePayment("stripe")}>
                  <Text style={styles.primaryText}>{paying ? "處理中…" : "繼續以 Stripe 付款"}</Text>
                </Pressable>
              ) : null}
              {order.paymentProofFileName && order.paymentStatus === "awaiting_payme" ? null : paymeReady ? (
                <Pressable style={styles.secondary} disabled={paying} onPress={() => void continuePayment("payme")}>
                  <Text style={styles.secondaryText}>
                    {order.paymentStatus === "awaiting_payme" ? "再次前往 PayMe" : "改用 PayMe 付款"}
                  </Text>
                </Pressable>
              ) : order.paymentStatus === "awaiting_payme" ? (
                <Text style={styles.note}>PayMe 暫時無法使用。</Text>
              ) : null}
            </View>
          ) : null}
          {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
          <View style={styles.artwork}>
            <Text style={styles.artworkLabel}>稿件</Text>
            {plates.length > 0 ? plates.map(plate => {
              const name = inkColorsFromIds([plate.colorId])[0]?.name ?? plate.colorId;
              return <View key={plate.colorId} style={styles.actions}>
                <Text>{name}　{plate.fileName}</Text>
                <Pressable style={styles.secondary} disabled={fileBusy} onPress={() => void openArtwork("view", plate.colorId)}>
                  <Text style={styles.secondaryText}>查看{name}稿件</Text>
                </Pressable>
                <Pressable style={styles.secondary} disabled={fileBusy} onPress={() => void openArtwork("share", plate.colorId)}>
                  <Text style={styles.secondaryText}>下載／分享</Text>
                </Pressable>
              </View>;
            }) : <>
            <Text>{artworkLabel}</Text>
            {previewUri ? (
              <Image source={{ uri: previewUri }} style={styles.preview} contentFit="contain" />
            ) : null}
            {fileInfo?.hasStoredFile ? (
              <View style={styles.actions}>
                <Pressable style={styles.secondary} disabled={fileBusy} onPress={() => void openArtwork("view")}>
                  <Text style={styles.secondaryText}>{fileBusy ? "處理中…" : "查看稿件"}</Text>
                </Pressable>
                <Pressable style={styles.secondary} disabled={fileBusy} onPress={() => void openArtwork("share")}>
                  <Text style={styles.secondaryText}>下載／分享</Text>
                </Pressable>
              </View>
            ) : null}
            </>}
            {fileError ? <Text style={styles.note}>{fileError}</Text> : null}
          </View>
        </View>
      ) : null}
      <Link href="/orders" asChild>
        <Pressable style={styles.secondary}>
          <Text style={styles.secondaryText}>回訂單列表</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

function InkSwatches({ colorIds }: { colorIds: string[] | undefined }) {
  const colors = inkColorsFromIds(colorIds);
  if (colors.length === 0) return null;
  return (
    <View style={styles.swatchRow}>
      {colors.map((color) => (
        <View key={color.id} style={[styles.swatch, { backgroundColor: color.hex }]}>
          <Text style={[styles.swatchText, { color: color.label }]}>{color.name}</Text>
        </View>
      ))}
    </View>
  );
}

function OrderProgress({ order }: { order: Order }) {
  const labels = ["已建立", "已付款", "已列印", "已完成"];
  const paid = order.paymentStatus === "paid" || order.paymentStatus === "demo";
  const stage = !paid ? 0 : order.status === "completed" ? 3 : order.status === "printing" ? 2 : 1;
  const cancelled = order.paymentStatus === "cancelled";
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.status}>{cancelled ? "已取消" : labels[stage]}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {labels.map((label, index) => (
          <Text key={label} style={index <= stage ? styles.status : styles.note}>
            {index < stage ? "✓" : index + 1} {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
  card: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 16, gap: 8 },
  title: { fontSize: 22, fontWeight: "900" },
  status: { fontWeight: "800", color: "#2346d6" },
  note: { lineHeight: 20 },
  actions: { gap: 8, marginTop: 4 },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  swatch: { borderWidth: 2, borderColor: "#1a1612", paddingHorizontal: 8, paddingVertical: 4 },
  swatchText: { fontWeight: "800", fontSize: 12 },
  primary: { backgroundColor: "#e23b6a", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
  error: { color: "#9f1239", fontWeight: "700" },
  artwork: { marginTop: 8, gap: 8, borderTopWidth: 2, borderTopColor: "#1a1612", paddingTop: 12 },
  artworkLabel: { fontWeight: "900", letterSpacing: 1 },
  preview: { width: "100%", height: 220, borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fff" },
});
