import { Link, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { api, resolveCheckoutBrowserUrl } from "@/lib/api";
import { inkColorNames, inkColorsFromIds } from "@/lib/ink-colors";
import { authHeaders, useSession } from "@/lib/session";
import {
  formatHkd,
  orderFileName,
  paperSizeLabel,
  paymentNote,
  paymentStatusLabel,
  statusLabel,
  type CheckoutMethod,
  type CheckoutResponse,
  type Order,
} from "@/lib/types";

const POLL_INTERVAL_MS = 2_000;
const POLL_LIMIT_MS = 30_000;

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const session = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [waitingForPayment, setWaitingForPayment] = useState(false);
  const pollStarted = useRef<number | null>(null);
  const signedIn = Boolean(session.accessToken || session.demoRole);
  const paymeReady = Boolean(session.config?.integrations.payme);

  const load = useCallback(
    async (options: { poll?: boolean } = {}) => {
      if (!session.ready || !id) return;
      if (!session.accessToken && !session.demoRole) {
        setError("請先登入。");
        setOrder(null);
        return;
      }
      try {
        const body = await api<{ order: Order }>(`/api/orders/${id}`, authHeaders(session));
        setOrder(body.order);
        setError(null);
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
    [session, id],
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
      setActionError("PayMe 尚未設定。不會把這張訂單標成已付款。");
      return;
    }
    setPaying(true);
    setActionError(null);
    try {
      const checkout = await api<CheckoutResponse>("/api/checkout", {
        method: "POST",
        body: { orderId: id, method },
        ...authHeaders(session),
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

  const canPay = order && (order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme");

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
          <Text style={styles.status}>
            {statusLabel(order.status)} · {paymentStatusLabel(order.paymentStatus)}
          </Text>
          {waitingForPayment ? <Text style={styles.status}>正在等待入帳</Text> : null}
          <Text>
            {paperSizeLabel(order)} · {inkColorNames(order.inkColorIds, order.inkColorCount)} · {order.copyQuantity} 張
          </Text>
          <InkSwatches colorIds={order.inkColorIds} />
          <Text>應付 {formatHkd(order.revenueCents)}</Text>
          <Text style={styles.note}>{paymentNote(order.paymentStatus)}</Text>
          {canPay ? (
            <View style={styles.actions}>
              {order.paymentStatus === "unpaid" ? (
                <Pressable style={styles.primary} disabled={paying} onPress={() => void continuePayment("stripe")}>
                  <Text style={styles.primaryText}>{paying ? "處理中…" : "繼續以 Stripe 付款"}</Text>
                </Pressable>
              ) : null}
              {paymeReady ? (
                <Pressable style={styles.secondary} disabled={paying} onPress={() => void continuePayment("payme")}>
                  <Text style={styles.secondaryText}>
                    {order.paymentStatus === "awaiting_payme" ? "再次前往 PayMe" : "改用 PayMe 付款"}
                  </Text>
                </Pressable>
              ) : order.paymentStatus === "awaiting_payme" ? (
                <Text style={styles.note}>PayMe 待設定，暫時無法再打開付款頁。</Text>
              ) : null}
            </View>
          ) : null}
          {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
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
});
