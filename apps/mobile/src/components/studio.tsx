import { Link, type Href } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";

export function Action({ href, label }: { href: Href; label: string }) {
  return <Link href={href} asChild>
    <Pressable style={s.action}>
      <Text style={s.button}>{label}</Text><Text style={s.button}>↗</Text>
    </Pressable>
  </Link>;
}

export const s = StyleSheet.create({
  page: { padding: 22, gap: 18, backgroundColor: "#fffaf2", flexGrow: 1 },
  title: { fontSize: 36, fontWeight: "900", color: "#151310", letterSpacing: -1 },
  heading: { fontSize: 23, fontWeight: "900" },
  body: { fontSize: 16, lineHeight: 26 },
  label: { color: "#bc1465", fontWeight: "900", letterSpacing: 2 },
  row: { flexDirection: "row", gap: 12 },
  image: { width: "100%", aspectRatio: 1.45 },
  action: { backgroundColor: "#151310", minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18 },
  button: { color: "#fffaf2", fontSize: 18, fontWeight: "800" },
  rule: { borderTopWidth: 1, paddingTop: 14, gap: 8 },
});
