import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { api } from "@/lib/api";
import { authHeaders, useSession } from "@/lib/session";
import { formatHkd, paperSizeLabel, statusLabel, type Order, type PaymentStatus } from "@/lib/types";

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session.ready || !id) return;
    if (!session.accessToken && !session.demoRole) {
      setError("請先登入。");
      return;
    }
    let cancelled = false;
    api<{ order: Order }>(`/api/orders/${id}`, authHeaders(session))
      .then((body) => {
        if (!cancelled) setOrder(body.order);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [session, id]);

  return (
    <View style={styles.page}>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!order && !error ? <Text>正在讀取訂單…</Text> : null}
      {order ? (
        <View style={styles.card}>
          <Text style={styles.title}>{order.fileName}</Text>
          <Text style={styles.status}>
            {statusLabel(order.status)} / {order.status}
          </Text>
          <Text>
            {paperSizeLabel(order)} · {order.inkColorCount} 色 · {order.copyQuantity} 張
          </Text>
          <Text>營收 {formatHkd(order.revenueCents)}</Text>
          <Text style={styles.note}>{paymentNote(order.paymentStatus)}</Text>
        </View>
      ) : null}
    </View>
  );
}

function paymentNote(status: PaymentStatus): string {
  switch (status) {
    case "demo":
      return "這是示範入帳，不是 Stripe 收款。";
    case "unpaid":
      return "尚未入帳。回到這個畫面不代表已經付款。";
    case "awaiting_payme":
      return "PayMe 待確認。個人收款連結不會自動入帳，工作室核對後才會標成已付款。";
    case "paid":
      return "已由 webhook 入帳。";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, padding: 20 },
  card: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 16, gap: 8 },
  title: { fontSize: 22, fontWeight: "900" },
  status: { fontWeight: "800", color: "#2346d6" },
  note: { lineHeight: 20 },
  error: { color: "#9f1239", fontWeight: "700" },
});
