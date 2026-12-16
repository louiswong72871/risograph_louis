import { Link, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { api } from "@/lib/api";
import { inkColorNames } from "@/lib/ink-colors";
import { authHeaders, useSession } from "@/lib/session";
import {
  formatHkd,
  orderFileName,
  paperSizeLabel,
  paymentStatusLabel,
  statusLabel,
  type Order,
} from "@/lib/types";

export function OrderList() {
  const session = useSession();
  if (!session.ready) return <Text>正在確認登入狀態…</Text>;
  return <OrdersForMember key={session.email ?? session.demoRole ?? "visitor"} />;
}

function OrdersForMember() {
  const router = useRouter();
  const request = useRef(0);
  const session = useSession();
  const [tab, setTab] = useState("全部");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const visible = orders?.filter(order => {
    const pending = order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme";
    if (tab === "待付款") return pending;
    if (tab === "已完成") return order.status === "completed" && !pending && order.paymentStatus !== "cancelled";
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(session.accessToken || session.demoRole);

  const load = useCallback(async () => {
    const current = ++request.current;
    if (!session.ready) return;
    if (!signedIn) {
      setOrders([]);
      return;
    }
    setError(null);
    try {
      const body = await api<{ orders: Order[] }>("/api/orders", authHeaders(session));
      if (current === request.current) setOrders(body.orders);
    } catch (caught) {
      if (current !== request.current) return;
      setOrders(null);
      setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
    }
  }, [session, signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => { request.current++; };
    }, [load]),
  );

  return (
    <>
      <Text style={styles.title}>我的訂單</Text>
      {signedIn && <View style={{ flexDirection: "row" }}>
        {["全部", "待付款", "已完成"].map(label => (
          <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: tab === label }}
            onPress={() => setTab(label)} style={{ flex: 1, paddingVertical: 14, borderBottomWidth: 2, borderColor: tab === label ? "#bc1465" : "#ccc" }}>
            <Text style={{ textAlign: "center", fontWeight: "800", color: tab === label ? "#bc1465" : "#161311" }}>{label}</Text>
          </Pressable>
        ))}
      </View>}
      {orders?.length && !visible?.length ? <Text>沒有{tab}的訂單。</Text> : null}
      {!signedIn ? (
        <View style={styles.card}>
          <Text>請先登入。</Text>
          <Pressable style={styles.primary} onPress={() => router.push("/login")}>
            <Text style={styles.primaryText}>前往登入</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <View style={styles.card}>
          <Text style={styles.error}>{error}</Text>
          <Pressable style={styles.secondary} onPress={() => void load()}>
            <Text style={styles.secondaryText}>重新整理</Text>
          </Pressable>
        </View>
      ) : null}
      {signedIn && orders === null && !error ? <Text>正在讀取訂單…</Text> : null}
      {signedIn && orders?.length === 0 ? (
        <View style={styles.card}>
          <Text>尚未有訂單。</Text>
        </View>
      ) : null}
      {signedIn && visible?.map((order) => (
        <Link key={order.id} href={`/orders/${order.id}`} asChild>
          <Pressable style={styles.card}>
            <Text style={styles.cardTitle}>{orderFileName(order.fileName)}</Text>
            <Text style={styles.status}>
              {statusLabel(order.status)} · {order.paymentProofFileName && order.paymentStatus === "awaiting_payme" ? "已交截圖，待核對" : paymentStatusLabel(order.paymentStatus)}
            </Text>
            <Text>
              {paperSizeLabel(order)} · {inkColorNames(order.inkColorIds, order.inkColorCount)} · {order.copyQuantity}{" "}
              張
            </Text>
            <Text>{formatHkd(order.revenueCents)}</Text>
          </Pressable>
        </Link>
      ))}
      <Link href="/orders/new" asChild>
        <Pressable style={styles.primary}>
          <Text style={styles.primaryText}>建立印單</Text>
        </Pressable>
      </Link>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
  title: { fontSize: 28, fontWeight: "900" },
  card: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 14, gap: 4 },
  cardTitle: { fontWeight: "800", fontSize: 16 },
  status: { fontWeight: "800", color: "#2346d6" },
  primary: { backgroundColor: "#2346d6", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
  error: { color: "#9f1239", fontWeight: "700" },
});
