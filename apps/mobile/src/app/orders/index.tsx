import { Link, useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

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

export default function OrdersScreen() {
  const router = useRouter();
  const session = useSession();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const signedIn = Boolean(session.accessToken || session.demoRole);

  const load = useCallback(async () => {
    if (!session.ready) return;
    if (!signedIn) {
      setOrders([]);
      return;
    }
    setError(null);
    try {
      const body = await api<{ orders: Order[] }>("/api/orders", authHeaders(session));
      setOrders(body.orders);
    } catch (caught) {
      setOrders(null);
      setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
    }
  }, [session, signedIn]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.row}>
        <Text style={styles.title}>我的訂單</Text>
        <Pressable onPress={() => void session.signOut()}>
          <Text style={styles.link}>登出</Text>
        </Pressable>
      </View>
      {!signedIn ? (
        <View style={styles.card}>
          <Text>請先登入。示範模式可以先以顧客身分繼續。</Text>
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
          <Text>還沒有訂單。建立印單後，可在這裡查看印製與付款狀態。</Text>
        </View>
      ) : null}
      {orders?.map((order) => (
        <Link key={order.id} href={`/orders/${order.id}`} asChild>
          <Pressable style={styles.card}>
            <Text style={styles.cardTitle}>{orderFileName(order.fileName)}</Text>
            <Text style={styles.status}>
              {statusLabel(order.status)} · {paymentStatusLabel(order.paymentStatus)}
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 28, fontWeight: "900" },
  link: { fontWeight: "800", color: "#2346d6" },
  card: { backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#1a1612", padding: 14, gap: 4 },
  cardTitle: { fontWeight: "800", fontSize: 16 },
  status: { fontWeight: "800", color: "#2346d6" },
  primary: { backgroundColor: "#2346d6", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
  error: { color: "#9f1239", fontWeight: "700" },
});
