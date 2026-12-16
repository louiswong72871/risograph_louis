import AsyncStorage from "@react-native-async-storage/async-storage";
import * as DocumentPicker from "expo-document-picker";
import { MaterialPreview } from "@/components/material-preview";
import { parseFulfillmentChoice, fulfillmentNeedsAddress, fulfillmentNeedsCustomerTime } from "../../../../web/src/lib/fulfill-choice";
import { formatHongKongDateTime, defaultFulfillAtOneWeek, parseFulfillAt } from "../../../../web/src/lib/fulfill-time";
import { Link, useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { api, apiBaseUrl, ApiError } from "@/lib/api";
import { selectArtwork, uploadArtwork, type Artwork } from "@/lib/artwork";
import { pendingOrderKey, readPendingOrder, type OrderSubmission, type UploadedPlate } from "@/lib/pending-order";
import { draftKey, readDraft } from "@/lib/order-draft";
import { dimensions, printSpecs, quantities, validQuote, type PrintQuote } from "@/lib/print-quote";
import { INK_COLORS, inkColorNames, inkColorsFromIds } from "@/lib/ink-colors";
import { authHeaders, useSession } from "@/lib/session";
import {
  formatHkd,
  fulfillmentMethodLabel,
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
  const session = useSession();
  if (!session.ready) return <Text>正在讀取會員狀態…</Text>;
  return <OrderForm key={session.userId ?? session.demoRole ?? "guest"} />;
}

function OrderForm() {
  const router = useRouter();
  const alive = useRef(true);
  const uploadController = useRef<AbortController | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; uploadController.current?.abort(); };
  }, []);
  const session = useSession();
  const [step, setStep] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [viewport, setViewport] = useState({ y: 0, height: 0 });
  const [materialLayouts, setMaterialLayouts] = useState<Record<string, { y: number; height: number }>>({});

  function saveMaterialLayout(key: string, layout: { y: number; height: number }) {
    setMaterialLayouts(current => {
      const previous = current[key];
      if (previous?.y === layout.y && previous.height === layout.height) return current;
      return { ...current, [key]: { y: layout.y, height: layout.height } };
    });
  }

  function materialNearViewport(group: string, id: string) {
    const section = materialLayouts[group];
    const row = materialLayouts[id];
    if (!section || !row || viewport.height <= 0) return false;
    const top = section.y + row.y;
    const margin = 96;
    return top < viewport.y + viewport.height + margin && top + row.height > viewport.y - margin;
  }
  const [fulfillAt, setFulfillAt] = useState("");
  const [photos, setPhotos] = useState<Record<string, { src: string; alt: string }>>({});
  useFocusEffect(useCallback(() => {
    let active = true;
    api<{ photos: typeof photos }>("/api/content?section=materials").then(result => {
      if (active) setPhotos(result.photos ?? {});
    }).catch(() => { if (active) setPhotos({}); });
    return () => { active = false; };
  }, []));
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState(String(dimensions.A4[0]));
  const [customHeight, setCustomHeight] = useState(String(dimensions.A4[1]));
  const [selectedColors, setSelectedColors] = useState<string[]>(["black"]);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const inkColorCount = selectedColors.length;
  const [copyQuantity, setCopyQuantity] = useState<number>(50);
  const [files, setFiles] = useState<Partial<Record<string, Artwork>>>({});
  const uploaded = useRef<Partial<Record<string, UploadedPlate>>>({});
  const picking = useRef(false);
  const [pendingOrder, setPendingOrder] = useState<OrderSubmission | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [progress, setProgress] = useState("");
  const colors = inkColorsFromIds(selectedColors);
  const artworkReady = colors.length > 0 && colors.every(color => files[color.id]);
  const specs = useMemo(() => printSpecs(paperSize, customWidth, customHeight, inkColorCount),
    [paperSize, customWidth, customHeight, inkColorCount]);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ specs: typeof specs; quotes?: Record<number, PrintQuote>; error?: string }>();
  const current = result?.specs === specs ? result : undefined;
  const quote = current?.quotes?.[copyQuantity];
  const price = quote ? formatHkd(quote.revenueCents) : null;
  const quoteError = specs.error ?? current?.error;
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [fulfillAddress, setFulfillAddress] = useState("");
  const [fulfillAddressEdited, setFulfillAddressEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const owner = session.userId ?? session.demoRole;
  const hasSession = Boolean(session.accessToken || session.demoRole);
  const [verified, setVerified] = useState<string | null>(null);
  const identity = session.accessToken ?? session.demoRole;
  const signedIn = hasSession && verified === identity;
  const [restoring, setRestoring] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [check, setCheck] = useState(0);

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([draftKey, pendingOrderKey]).then(([[, raw], [, pending]]) => {
      if (!active) return;
      const saved = readPendingOrder(pending, owner);
      if (saved) {
        setPendingOrder(saved);
        setRecovering(true);
        setStep(3);
        return;
      }
      const draft = readDraft(raw);
      if (!draft) return;
      setPaperSize(draft.paperSize);
      const restored = draft.paperSize === "custom" ? [draft.customWidth, draft.customHeight] : dimensions[draft.paperSize];
      setCustomWidth(String(restored[0]));
      setCustomHeight(String(restored[1]));
      setSelectedColors(draft.selectedColors);
      setCopyQuantity(draft.copyQuantity);
      if (hasSession) setStep(1);
    }).catch(() => {
      if (active) setError("無法讀取試算，請重新選擇規格。");
    }).finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, [hasSession, owner]);

  useFocusEffect(useCallback(() => {
    if (signedIn && !restoring) {
      void AsyncStorage.removeItem(draftKey).catch(() => setError("未能清除本機試算，請登出後重試。"));
    }
  }, [signedIn, restoring]));

  async function advance() {
    if (signedIn || step > 0) return go(step + 1);
    setSaving(true);
    setError(null);
    try {
      const draft = readDraft(JSON.stringify({ paperSize, customWidth, customHeight, selectedColors, copyQuantity }));
      if (!draft) throw new Error();
      await AsyncStorage.setItem(draftKey, JSON.stringify(draft));
      if (alive.current) router.push("/login?from=order");
    } catch {
      setError("無法保存試算規格，請重試。");
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  useEffect(() => {
    if (!hasSession) return;
    let cancelled = false;
    setVerificationError("");
    api<{ user?: { address?: string | null } }>("/api/me", authHeaders(session))
      .then(({ user }) => {
        if (cancelled) return;
        if (!user) {
          setVerified(null);
          setVerificationError("登入已失效，請重新登入。");
          return;
        }
        setVerified(identity);
        if (!fulfillAddressEdited && user.address?.trim()) setFulfillAddress(user.address.trim());
      })
      .catch(() => { if (!cancelled) { setVerified(null); setVerificationError("無法確認會員身分，請重試。"); } });
    return () => { cancelled = true; };
  }, [hasSession, identity, session, fulfillAddressEdited, check]);

  useEffect(() => {
    if (!specs.input) return;
    let active = true;
    const handle = setTimeout(() => {
      void Promise.all(quantities.map(async quantity => {
        const { quote } = await api<{ quote?: PrintQuote }>("/api/pricing/quote", {
          method: "POST", body: { ...specs.input, copyQuantity: quantity },
        });
        if (!validQuote(quote)) throw new Error("報價資料不完整，請重新詢價。");
        return [quantity, quote] as const;
      })).then(entries => {
        if (active) setResult({ specs, quotes: Object.fromEntries(entries) });
      }).catch((err: unknown) => {
        if (active) setResult({ specs, error: err instanceof Error ? err.message : "無法計價" });
      });
    }, 200);
    return () => { active = false; clearTimeout(handle); };
  }, [specs, retry]);

  function toggleColor(id: string) {
    if (selectedColors.includes(id)) {
      setColorMessage(null);
      setSelectedColors(selectedColors.filter((color) => color !== id));
      clearArtwork(id);
      return;
    }
    if (selectedColors.length >= MAX_INK_COLORS) {
      setColorMessage("最多三色。");
      return;
    }
    setColorMessage(null);
    setSelectedColors([...selectedColors, id]);
  }

  async function pickFile(colorId: string) {
    if (!signedIn || picking.current || uploadController.current || pendingOrder) return;
    picking.current = true;
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (result.canceled || !alive.current) return;
      const artwork = selectArtwork(result.assets[0]);
      delete uploaded.current[colorId];
      setFiles(current => ({ ...current, [colorId]: artwork }));
    } catch (caught) {
      if (alive.current) setError(caught instanceof Error ? caught.message : "無法讀取稿件。");
    } finally {
      picking.current = false;
    }
  }

  const steps = ["印刷規格", "稿件", "交收", "確認訂單"];
  const fulfillment = parseFulfillmentChoice({ method: fulfillmentMethod, address: fulfillAddress });
  const handoverTime = parseFulfillAt(fulfillAt.trim().replace(" ", "T"));
  const fulfillmentReady = fulfillment.ok && (fulfillment.method === "mail" || handoverTime.ok);
  const deliveryTime = fulfillmentMethod === "mail" ? defaultFulfillAtOneWeek().toISOString()
    : handoverTime.ok ? handoverTime.iso : null;

  function clearArtwork(colorId: string) {
    delete uploaded.current[colorId];
    setFiles(current => {
      const next = { ...current };
      delete next[colorId];
      return next;
    });
  }

  async function submit() {
    if (uploadController.current || step !== 3 || !signedIn || !owner) return;
    if (!pendingOrder && (!quote || !specs.input || !artworkReady || !fulfillmentReady)) {
      setError(!fulfillment.ok ? fulfillment.error : fulfillment.method !== "mail" && !handoverTime.ok
        ? handoverTime.error : "請核對稿件及報價。");
      return;
    }
    const controller = new AbortController();
    uploadController.current = controller;
    setSubmitting(true);
    setError(null);
    try {
      let body = pendingOrder;
      if (!body && fulfillment.ok && specs.input) {
        const plates: UploadedPlate[] = [];
        for (const color of colors) {
          setProgress("正在上傳" + color.name + "稿件…");
          try {
            uploaded.current[color.id] ??= await uploadArtwork(color.id, files[color.id]!, authHeaders(session), controller.signal);
            plates.push(uploaded.current[color.id]!);
          } catch (cause) {
            throw new Error(color.name + "稿件：" + (cause instanceof Error ? cause.message : "上傳失敗。"));
          }
        }
        if (controller.signal.aborted) return;
        body = {
          ...specs.input, inkColorIds: selectedColors, copyQuantity, plates,
          fulfillmentMethod: fulfillment.method, fulfillAddress: fulfillment.address,
          fulfillAt: fulfillment.method === "mail" ? null : deliveryTime, retryableSubmission: true,
        };
        await AsyncStorage.setItem(pendingOrderKey, JSON.stringify({ owner, body }));
        setPendingOrder(body);
      }
      if (!body || controller.signal.aborted) return;
      setProgress("正在建立訂單…");
      const created = await api<{ order: { id: string } }>("/api/orders", {
        method: "POST", body, ...authHeaders(session),
      });
      await AsyncStorage.removeItem(pendingOrderKey).catch(() => undefined);
      if (alive.current) router.replace(`/orders/${created.order.id}`);
    } catch (caught) {
      if (alive.current) {
        if (caught instanceof ApiError && caught.status === 400) {
          await AsyncStorage.removeItem(pendingOrderKey).catch(() => undefined);
          if (alive.current) {
            setPendingOrder(null);
            if (recovering) { setRecovering(false); go(0); }
            else if (caught.code === "artwork_reupload_required" && caught.colorId) {
              const color = colors.find(item => item.id === caught.colorId);
              if (color) {
                clearArtwork(color.id);
                go(1);
                setError(`請重新選擇${color.name}稿件。${caught.message}`);
                return;
              }
            }
          }
        }
        setError(caught instanceof Error ? caught.message : "送出失敗。");
      }
    } finally {
      uploadController.current = null;
      if (alive.current) {
        setProgress("");
        setSubmitting(false);
      }
    }
  }

  function go(next: number) {
    setError(null);
    setStep(next);
    setViewport(current => ({ ...current, y: 0 }));
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  if (restoring || saving) return <Text>正在處理試算規格…</Text>;
  const canAdvance = !(hasSession && !signedIn) && !!price && (step === 0 ? Boolean(price && inkColorCount) :
    step === 1 ? signedIn && artworkReady : fulfillmentReady);

  return (
    <ScrollView ref={scroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled"
      onLayout={event => {
        const height = event.nativeEvent.layout.height;
        setViewport(current => current.height === height ? current : { ...current, height });
      }}
      onScroll={event => {
        const { contentOffset, layoutMeasurement } = event.nativeEvent;
        setViewport({ y: contentOffset.y, height: layoutMeasurement.height });
      }}
      scrollEventThrottle={32}>
      {hasSession && !signedIn && <View>
        <Text>{verificationError || "正在確認會員身分…"}</Text>
        {!!verificationError && <>
          <Pressable style={styles.secondary} onPress={() => setCheck(n => n + 1)}><Text>重新驗證</Text></Pressable>
          <Link href="/login?from=order" style={styles.link}>重新登入</Link>
        </>}
      </View>}
      <Text style={styles.title}>{step + 1} / 4　{steps[step]}</Text>
      {recovering ? <Text>上次提交尚未確認。請重試以取得訂單結果。</Text> : step === 0 ? <>
      <Text style={styles.label}>紙張尺寸</Text>
      <View style={styles.paperList} onLayout={event => saveMaterialLayout("paper", event.nativeEvent.layout)}>
        {PAPERS.map((item) => {
          const selected = paperSize === item.size;
          const photo = photos[item.size];
          return (
            <Pressable
              key={item.size}
              accessibilityRole="radio"
              accessibilityHint={photo?.alt ?? item.alt}
              accessibilityLabel={item.size === "custom" ? "自訂尺寸" : item.label + "，" + dimensions[item.size].join(" 乘 ") + " 毫米"}
              accessibilityState={{ checked: selected }}
              style={[styles.paperCard, selected && styles.paperSelected]}
              onLayout={event => saveMaterialLayout(item.size, event.nativeEvent.layout)}
              onPress={() => {
                setPaperSize(item.size);
                if (item.size !== "custom") {
                  setCustomWidth(String(dimensions[item.size][0]));
                  setCustomHeight(String(dimensions[item.size][1]));
                }
              }}
            >
              <View style={styles.paperCopy}>
                <Text style={styles.paperLabel}>{item.label}{selected ? " ✓" : ""}</Text>
                <Text style={styles.measure}>
                  {item.size === "custom" ? "輸入寬高" : dimensions[item.size].join(" × ") + " mm"}
                </Text>
              </View>
              <View style={styles.paperPreview}>
                <MaterialPreview sample={{ size: item.size }} visible={materialNearViewport("paper", item.size)}
                  source={photo ? apiBaseUrl() + photo.src : undefined} alt={photo?.alt ?? item.alt}
                  fallback={{ source: item.source, alt: item.alt }} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.row}>
          <View style={styles.customField}>
            <Text style={styles.label}>寬（mm）</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={customWidth}
              accessibilityLabel="寬（毫米）" selectTextOnFocus
              onChangeText={value => { setCustomWidth(value); setPaperSize("custom"); }}
            />
          </View>
          <View style={styles.customField}>
            <Text style={styles.label}>高（mm）</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={customHeight}
              accessibilityLabel="高（毫米）" selectTextOnFocus
              onChangeText={value => { setCustomHeight(value); setPaperSize("custom"); }}
            />
          </View>
      </View>
      <Text style={styles.label}>墨色　{inkColorCount} / 3</Text>
      <View style={styles.row} onLayout={event => saveMaterialLayout("ink", event.nativeEvent.layout)}>
        {INK_COLORS.map((color) => {
          const selected = selectedColors.includes(color.id);
          const photo = photos[color.id];
          return (
            <Pressable
              key={color.id}
              accessibilityRole="checkbox"
              accessibilityLabel={photo ? color.name + "，" + photo.alt : color.name}
              accessibilityState={{ checked: selected }}
              style={[styles.swatch, selected && styles.selectedInk]}
              onLayout={event => saveMaterialLayout(color.id, event.nativeEvent.layout)}
              onPress={() => toggleColor(color.id)}
            >
              <MaterialPreview visible={materialNearViewport("ink", color.id)} sample={{ ink: color.hex }} source={photo ? apiBaseUrl() + photo.src : undefined} alt={photo?.alt ?? color.name + "色辦"} />
              <View style={styles.inkName}>
                <Text style={selected ? styles.chipOnText : { fontWeight: "700" }}>{color.name}</Text>
                {selected && <Text style={styles.chipOnText}>✓ {selectedColors.indexOf(color.id) + 1}</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
      {colorMessage ? <Text style={styles.error}>{colorMessage}</Text> : null}
      <Text style={styles.label}>印量</Text>
      <View style={styles.row}>
        {quantities.map(n => {
          const selected = n === copyQuantity;
          const option = current?.quotes?.[n];
          return <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected }}
            style={[styles.quantity, selected && styles.chipOn]} onPress={() => setCopyQuantity(n)}>
            <Text style={[styles.label, selected && styles.chipOnText]}>{n} 張</Text>
            <Text style={selected ? styles.chipOnText : undefined}>{option ? formatHkd(option.revenueCents) : "—"}</Text>
          </Pressable>;
        })}
      </View>
      </> : !signedIn ? <>
        <Text>確認會員身分後即可交稿。</Text>
      </> : step === 1 ? <>
      <Text>每種墨色選一份 PDF 或 AI，每份最多 20 MB。</Text>
      {colors.map(color => (
        <View key={color.id} style={styles.plate}>
          <View style={styles.plateHeading}>
            <View style={[styles.inkSample, { backgroundColor: color.hex }]} />
            <Text style={styles.label}>{color.name}</Text>
          </View>
          {files[color.id] && <Text>{files[color.id]?.fileName}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={"選擇" + color.name + "稿件"}
            style={styles.secondary} onPress={() => void pickFile(color.id)}>
            <Text style={styles.secondaryText}>{files[color.id] ? "更換稿件" : "選擇稿件"}</Text>
          </Pressable>
        </View>
      ))}
      </> : step === 2 ? <>
      <Text style={styles.label}>交收</Text>
      <View style={styles.row}>
        {(["pickup", "meetup", "mail"] as const).map(option => (
          <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: fulfillmentMethod === option }}
            style={[styles.chip, fulfillmentMethod === option && styles.chipOn]}
            onPress={() => setFulfillmentMethod(option)}>
            <Text style={fulfillmentMethod === option ? styles.chipOnText : undefined}>{fulfillmentMethodLabel(option)}</Text>
          </Pressable>
        ))}
      </View>
      {fulfillmentNeedsAddress(fulfillmentMethod) && <View>
        <Text style={styles.label}>{fulfillmentMethod === "mail" ? "郵寄地址" : "面交地址"}</Text>
        <TextInput accessibilityLabel={fulfillmentMethod === "mail" ? "郵寄地址" : "面交地址"}
          style={styles.input} value={fulfillAddress} maxLength={300}
          onChangeText={value => { setFulfillAddressEdited(true); setFulfillAddress(value); }} />
      </View>}
      {fulfillmentNeedsCustomerTime(fulfillmentMethod) && <>
        <Text style={styles.label}>交收時間（香港時間）</Text>
        <Text>至少 5 個工作天後</Text>
        <TextInput accessibilityLabel="交收時間" style={styles.input} value={fulfillAt}
          placeholder="YYYY-MM-DD HH:mm" onChangeText={setFulfillAt} />
        {!!fulfillAt && !handoverTime.ok && <Text style={styles.error}>{handoverTime.error}</Text>}
      </>}
      {fulfillmentMethod === "mail" && <Text>預計下單後一星期寄出。</Text>}
      </> : <>
      <Text style={styles.label}>分色稿件</Text>
      {colors.map(color => <Text key={color.id}>{color.name}　{files[color.id]?.fileName}</Text>)}
      {fulfillment.ok && <>
        <Text style={styles.label}>{fulfillmentMethodLabel(fulfillment.method)}</Text>
        {fulfillment.address && <Text>{fulfillment.address}</Text>}
        <Text>{fulfillment.method === "mail" ? "預計寄出 " : "交收時間 "}{formatHongKongDateTime(deliveryTime)}</Text>
      </>}
      </>}
      {!recovering && (quote ? <View accessibilityLiveRegion="polite" style={styles.quote}>
        <Text style={{ fontWeight: "800" }}>{specs.input?.paperSize === "custom" ? customWidth + " × " + customHeight + " mm" : specs.input?.paperSize} · {inkColorNames(selectedColors, inkColorCount)} · {copyQuantity} 張</Text>
        {([["固定費", quote.setupFeeCents], ["紙張費", quote.paperChargeCents], ["墨色費", quote.inkChargeCents]] as const).map(([label, cents]) =>
          <View key={label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text>{label}</Text><Text>{formatHkd(cents)}</Text>
          </View>)}
        <Text style={styles.price}>合計 {price}</Text>
      </View> : !quoteError && <Text>正在詢價…</Text>)}
      {!recovering && current?.error && <Pressable style={styles.secondary} onPress={() => { setResult(undefined); setRetry(n => n + 1); }}>
        <Text style={styles.secondaryText}>重新詢價</Text>
      </Pressable>}
      {!recovering && quoteError ? <Text style={styles.error}>{quoteError}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!!progress && <Text accessibilityLiveRegion="polite">{progress}</Text>}
      {pendingOrder && !recovering && !submitting && <Text>請重試同一筆提交以確認訂單狀態。</Text>}
      {step > 0 && <Pressable disabled={submitting || !!pendingOrder} style={styles.secondary} onPress={() => go(step - 1)}>
        <Text style={styles.secondaryText}>上一步</Text>
      </Pressable>}
      {step < 3 ? <Pressable disabled={!canAdvance || (step > 0 && !signedIn)} style={[styles.primary, !canAdvance && {opacity: 0.45}]} onPress={() => void advance()}>
        <Text style={styles.primaryText}>{step === 0 && !signedIn ? "下一步：會員登入" : "下一步：" + steps[step+1]}</Text>
      </Pressable> : signedIn && <Pressable
        style={styles.primary}
        disabled={submitting || (!pendingOrder && (!price || !fulfillmentReady || !artworkReady))}
        onPress={() => void submit()}
      >
        <Text style={styles.primaryText}>{submitting ? "送出中…" : pendingOrder ? "重試建立訂單" : "建立訂單"}</Text>
      </Pressable>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 10 },
  plate: { gap: 8, padding: 12, borderWidth: 2, backgroundColor: "#fffaf2" },
  plateHeading: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  inkSample: { width: 16, height: 16, borderWidth: 1 },
  title: { fontSize: 28, fontWeight: "900" },
  label: { fontWeight: "800", marginTop: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  paperList: { gap: 12 },
  paperCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#1a1612",
    backgroundColor: "#fffaf2",
    paddingVertical: 6,
    paddingHorizontal: 14,
    gap: 12,
  },
  paperCopy: { flex: 1, gap: 2 },
  paperPreview: { width: 88 },
  measure: { color: "#59504a", fontSize: 13, fontVariant: ["tabular-nums"] },
  paperSelected: { backgroundColor: "#fff", borderColor: "#bc1465" },
  paperLabel: { fontWeight: "800", fontSize: 20 },
  customField: { flexGrow: 1, flexBasis: 120, gap: 4 },
  chip: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: "#bc1465" },
  chipOnText: { color: "#fffaf2", fontWeight: "800" },
  input: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 10 },
  swatch: { flexBasis: "47%", flexGrow: 1, backgroundColor: "#fffaf2", borderWidth: 2, borderColor: "#161311" },
  selectedInk: { backgroundColor: "#161311" },
  inkName: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 4, paddingHorizontal: 9, paddingVertical: 7 },
  quantity: { flexGrow: 1, flexBasis: 90, gap: 6, alignItems: "center", paddingVertical: 10, borderWidth: 2, backgroundColor: "#fffaf2" },
  quote: { gap: 8, backgroundColor: "#fffaf2", borderTopWidth: 2, padding: 14 },
  price: { fontSize: 20, fontWeight: "900" },
  primary: { backgroundColor: "#bc1465", borderWidth: 2, borderColor: "#1a1612", padding: 14 },
  primaryText: { color: "#fffaf2", fontWeight: "800", textAlign: "center" },
  secondary: { borderWidth: 2, borderColor: "#1a1612", backgroundColor: "#fffaf2", padding: 14 },
  secondaryText: { fontWeight: "800", textAlign: "center" },
  link: { fontWeight: "800", color: "#2346d6" },
  error: { color: "#9f1239", fontWeight: "700" },
});
