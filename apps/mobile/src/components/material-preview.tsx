import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { dimensions } from "@/lib/print-quote";
import type { OrderablePaperSize } from "@/lib/types";

type Sample =
  | { size: OrderablePaperSize; ink?: never }
  | { ink: string; size?: never };

export function MaterialPreview({ sample, source, alt, visible, fallback }: {
  sample: Sample;
  source?: number | string;
  alt: string;
  visible: boolean;
  fallback?: { source: number; alt: string };
}) {
  const [failed, setFailed] = useState<(number | string)[]>([]);
  const selected = source !== undefined && !failed.includes(source)
    ? { source, alt }
    : fallback && !failed.includes(fallback.source) ? fallback : undefined;
  const isPaper = sample.size !== undefined;
  const ratio = sample.size && sample.size !== "custom"
    ? dimensions[sample.size][0] / dimensions[sample.size][1] : 0.85;
  return <View style={isPaper ? styles.paper : styles.ink}>
    {visible && selected ? (
      <Image source={selected.source} accessibilityLabel={selected.alt} style={StyleSheet.absoluteFill}
        contentFit={isPaper ? "contain" : "cover"} cachePolicy="memory-disk"
        onError={() => setFailed(previous => [...previous, selected.source])} />
    ) : isPaper ? (
      <View style={{ height: "80%", aspectRatio: ratio, borderWidth: 1,
        borderStyle: sample.size === "custom" ? "dashed" : "solid", backgroundColor: "#fff" }} />
    ) : (
      [1, 0.65, 0.35].map(opacity => <View key={opacity}
        style={{ backgroundColor: sample.ink, opacity, flex: opacity === 1 ? 4 : 1 }} />)
    )}
  </View>;
}

const styles = StyleSheet.create({
  paper: { height: 56, backgroundColor: "#fffaf2", justifyContent: "center", alignItems: "center" },
  ink: { height: 38, backgroundColor: "#fffaf2", flexDirection: "row" },
});
