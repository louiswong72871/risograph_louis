"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { MemberAuthForm } from "@/components/member-auth-form";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { formatTwd } from "@/lib/money";
import { clearOrderDraft, loadOrderDraft, saveOrderDraft } from "@/lib/order-draft";
import { validateUploadRequest } from "@/lib/upload-validation";
import type { CheckoutMethod } from "@/lib/payme";
import {
  CUSTOM_MAX_LONG_SIDE_MM,
  CUSTOM_MAX_SHORT_SIDE_MM,
  CUSTOM_MIN_SIDE_MM,
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  paperPricePerCopyCents,
  quoteOrder,
  validateQuoteInput,
  type QuoteInput,
} from "@/lib/pricing";
import type { InkColorCount, OrderablePaperSize } from "@/lib/types";

const PAPER_OPTIONS: {
  size: OrderablePaperSize;
  label: string;
  mm: string | null;
  src: string;
  alt: string;
}[] = [
  { size: "A3", label: "A3", mm: "297×420", src: "/paper-sizes/paper-a3.webp", alt: "母版上的一張 A3" },
  { size: "A4", label: "A4", mm: "210×297", src: "/paper-sizes/paper-a4.webp", alt: "並排的兩張 A4" },
  { size: "A5", label: "A5", mm: "148×210", src: "/paper-sizes/paper-a5.webp", alt: "四張 A5" },
  { size: "A6", label: "A6", mm: "105×148", src: "/paper-sizes/paper-a6.webp", alt: "八張 A6" },
  {
    size: "custom",
    label: "自訂",
    mm: null,
    src: "/paper-sizes/paper-custom.webp",
    alt: "自訂矩形，標著寬高與問號毫米",
  },
];
const MAX_INK_COLORS = 3;
const COPY_QUANTITIES = [10, 50, 100] as const;

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const [stage, setStage] = useState<"specifications" | "checkout">("specifications");
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>(["black"]);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoringDraft, setRestoringDraft] = useState(true);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const submitLock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const inkColorCount = toInkColorCount(selectedColors.length);
  const parsedQuote = validateQuoteInput({
    paperSize,
    inkColorCount: inkColorCount ?? selectedColors.length,
    copyQuantity,
    widthMm: paperSize === "custom" ? customWidth : null,
    heightMm: paperSize === "custom" ? customHeight : null,
  });
  const quoteInput = parsedQuote.ok ? parsedQuote.value : null;
  const quote = quoteInput ? quoteOrder(quoteInput) : null;
  const quoteError = parsedQuote.ok ? null : parsedQuote.error;
  const paper = PAPER_OPTIONS.find((item) => item.size === paperSize) ?? PAPER_OPTIONS[0];
  const pickedColors = selectedColors.flatMap((id) => {
    const color = INK_COLORS.find((item) => item.id === id);
    return color ? [color] : [];
  });

  useEffect(() => {
    let cancelled = false;
    loadOrderDraft().then(async (draft) => {
      if (cancelled || !draft) return;
      setPaperSize(draft.paperSize);
      setCustomWidth(draft.customWidth);
      setCustomHeight(draft.customHeight);
      setSelectedColors(draft.selectedColors);
      setCopyQuantity(draft.copyQuantity);
      setMethod(draft.method);
      setStage("checkout");
      if (draft.file) {
        const restored = new File([draft.file.bytes], draft.file.name, {
          type: draft.file.bytes.type, lastModified: draft.file.lastModified,
        });
        setFile(restored);
        if (restored.type.startsWith("image/")) setPreviewUrl(URL.createObjectURL(restored));
      }
      setDraftMessage("已恢復登入前的規格與稿件，請確認摘要後再付款。");
      // Consume the local copy once restored; a new OAuth attempt saves a fresh one.
      await clearOrderDraft().catch(() => {
        if (!cancelled) setDraftMessage("已恢復規格與稿件，但本機暫存未能清除。請在共用裝置使用完畢後清除網站資料。");
      });
    }).catch(() => {
      if (!cancelled) setDraftMessage("本機草稿無法讀取或已過期，請確認規格並重新選擇稿件。");
    }).finally(() => {
      if (!cancelled) setRestoringDraft(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function toggleColor(id: InkColorId) {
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

  const paymeReady = Boolean(config?.integrations.payme);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function chooseFile(next: File | null) {
    setError(null);
    setPreviewUrl(null);
    if (!next) {
      setFile(null);
      setFileError(null);
      return;
    }
    const validation = validateUploadRequest({
      fileName: next.name, contentType: next.type, sizeBytes: next.size,
    });
    setFile(validation.ok ? next : null);
    setFileError(validation.ok ? null : validation.error);
    if (validation.ok && (next.type === "image/png" || next.type === "image/jpeg")) {
      setPreviewUrl(URL.createObjectURL(next));
    }
  }

  function changeStage(next: "specifications" | "checkout") {
    if (next === "checkout" && !parsedQuote.ok) {
      setError(parsedQuote.error);
      return;
    }
    setError(null);
    setStage(next);
    requestAnimationFrame(() => stageHeading.current?.focus());
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function submit() {
    if (submitLock.current || restoringDraft) return;
    if (!user) {
      setStage("checkout");
      setError(null);
      return;
    }
    if (!inkColorCount) {
      setError("請選 1 到 3 色。");
      return;
    }
    if (!file) {
      setError("請選擇 PDF、PNG 或 JPG。");
      return;
    }
    if (!parsedQuote.ok) {
      setError(parsedQuote.error);
      return;
    }
    if (method === "payme" && !paymeReady) {
      setError("PayMe 尚未設定。不會把這張訂單標成已付款。");
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      let orderId = createdOrderId;
      if (!orderId) {
        const presignResponse = await fetch("/api/uploads/presign", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ fileName: file.name, contentType: file.type, sizeBytes: file.size }),
        });
        const presign = (await presignResponse.json()) as {
          error?: string;
          demo?: boolean;
          uploadUrl?: string | null;
          headers?: Record<string, string>;
          objectKey?: string;
          safeFileName?: string;
        };
        if (!presignResponse.ok || !presign.objectKey) {
          throw new Error(presign.error ?? "無法準備上傳。");
        }
        if (presign.uploadUrl) {
          const uploadResponse = await fetch(presign.uploadUrl, {
            method: "PUT",
            headers: presign.headers,
            body: file,
          });
          if (!uploadResponse.ok) throw new Error("檔案上傳到 R2 失敗。");
        }
        const orderResponse = await fetch("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            paperSize: parsedQuote.value.paperSize,
            widthMm: parsedQuote.value.widthMm,
            heightMm: parsedQuote.value.heightMm,
            inkColorCount: parsedQuote.value.inkColorCount,
            copyQuantity: parsedQuote.value.copyQuantity,
            fileName: file.name,
            contentType: file.type,
            sizeBytes: file.size,
            objectKey: presign.objectKey,
          }),
        });
        const created = (await orderResponse.json()) as { error?: string; order?: { id: string } };
        if (!orderResponse.ok || !created.order) throw new Error(created.error ?? "建立訂單失敗。");
        orderId = created.order.id;
        setCreatedOrderId(orderId);
        await clearOrderDraft().catch(() => {
          // A local cleanup failure must not discard a successfully created order.
          setDraftMessage("訂單已建立；本機暫存未能清除，使用完畢後請清除網站資料。");
        });
      }
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, method }),
      });
      const checkout = (await checkoutResponse.json()) as { error?: string; url?: string | null; demo?: boolean };
      if (!checkoutResponse.ok) throw new Error(checkout.error ?? "無法結帳。");
      if (checkout.url) {
        window.location.assign(checkout.url);
        return;
      }
      router.push(`/orders/${orderId}?checkout=${checkout.demo ? "demo" : "success"}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "送出失敗。");
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  const locked = submitting || restoringDraft || Boolean(createdOrderId);
  const paperLabel = paperSize === "custom"
    ? (quoteInput ? `自訂 ${quoteInput.widthMm} × ${quoteInput.heightMm} mm` : "自訂尺寸")
    : `${paper.label} · ${paper.mm} mm`;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 md:px-10 md:py-12">
      <header className="mb-8 grid gap-3">
        <h1 className="misregister text-4xl font-black md:text-6xl">下單</h1>
        <ol className="flex gap-0 border-b-2 border-foreground/20 text-sm font-bold sm:text-base" aria-label="下單進度">
          <li className={stage === "specifications" ? "border-b-4 border-primary pb-3 pr-6" : "pb-3 pr-6"} aria-current={stage === "specifications" ? "step" : undefined}>
            <button type="button" disabled={locked} onClick={() => changeStage("specifications")}>1. 選規格</button>
          </li>
          <li className={stage === "checkout" ? "border-b-4 border-primary px-6 pb-3" : "px-6 pb-3"} aria-current={stage === "checkout" ? "step" : undefined}>
            <button type="button" disabled={locked} onClick={() => changeStage("checkout")}>2. 交稿與付款</button>
          </li>
        </ol>
        {restoringDraft ? <p role="status" className="text-sm">正在確認本機草稿…</p> : null}
        {draftMessage ? <p role="status" className="text-sm leading-7">{draftMessage}</p> : null}
      </header>

      <div className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:gap-12">
        <div className="min-w-0">
          {stage === "specifications" ? (
            <fieldset disabled={locked} className="grid min-w-0 gap-8">
              <legend className="sr-only">印刷規格</legend>
              <section className="grid gap-4">
                <h2 ref={stageHeading} tabIndex={-1} className="text-2xl font-black">紙張尺寸</h2>
                <p className="text-sm leading-7">稿件請使用相同尺寸，重要文字與圖像留出裁切邊距。</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" role="group" aria-label="紙張尺寸">
                  {PAPER_OPTIONS.map((item) => (
                    <button key={item.size} type="button" aria-pressed={paperSize === item.size} onClick={() => setPaperSize(item.size)}
                      className={`grid min-w-0 gap-2 border-2 bg-card p-3 text-center ${paperSize === item.size ? "border-primary ring-2 ring-primary" : "border-foreground/40"}`}>
                      <span className="relative block h-24 w-full sm:h-28"><Image src={item.src} alt={item.alt} fill unoptimized sizes="160px" className="object-contain" /></span>
                      <span className="font-black">{item.label}</span>
                      <span className="text-xs">{item.mm ? `${item.mm} mm` : "自訂寬高"}</span>
                    </button>
                  ))}
                </div>
                {paperSize === "custom" ? (
                  <div className="grid gap-3 border-l-2 border-primary pl-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="grid gap-2 text-sm font-bold">寬（mm）<Input inputMode="numeric" min={CUSTOM_MIN_SIDE_MM} step={1} type="number" value={customWidth} onChange={(e) => setCustomWidth(e.target.value)} /></label>
                      <label className="grid gap-2 text-sm font-bold">高（mm）<Input inputMode="numeric" min={CUSTOM_MIN_SIDE_MM} step={1} type="number" value={customHeight} onChange={(e) => setCustomHeight(e.target.value)} /></label>
                    </div>
                    <p className="text-sm leading-6">每邊至少 {CUSTOM_MIN_SIDE_MM} mm，短邊最多 {CUSTOM_MAX_SHORT_SIDE_MM} mm，長邊最多 {CUSTOM_MAX_LONG_SIDE_MM} mm。請輸入整數。</p>
                  </div>
                ) : null}
              </section>
              <section className="grid gap-4 border-t border-foreground/20 pt-7">
                <div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-2xl font-black">墨色</h2><span className="text-sm font-bold" aria-live="polite">已選 {selectedColors.length} / 3 色</span></div>
                <p className="text-sm leading-7">每種墨色各印一層，最多選三色。色票供參考，訂單記錄色數，請在多色稿件內標示分版與色名。</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="選擇墨色">
                  {INK_COLORS.map((color) => {
                    const selected = selectedColors.includes(color.id);
                    return <button key={color.id} type="button" aria-pressed={selected} onClick={() => toggleColor(color.id)} className={`grid min-h-24 content-between gap-2 border-2 p-3 text-left ${selected ? "border-primary ring-2 ring-primary" : "border-foreground/30"}`} style={{ backgroundColor: color.hex, color: color.label }}>
                      <span className="text-base font-black">{color.name}</span>
                      <span className="flex flex-wrap items-end justify-between gap-1 text-xs"><span>{color.classic}</span>{selected ? <strong>已選</strong> : null}</span>
                    </button>;
                  })}
                </div>
                {colorMessage ? <p role="status" className="text-sm font-bold">{colorMessage}</p> : null}
              </section>
              <section className="grid gap-4 border-t border-foreground/20 pt-7">
                <h2 className="text-2xl font-black">印量</h2>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="印量">
                  {COPY_QUANTITIES.map((quantity) => {
                    const priced = quoteInput ? priceFor(quoteInput, quantity) : null;
                    return <button key={quantity} type="button" aria-pressed={copyQuantity === quantity} onClick={() => setCopyQuantity(quantity)}
                      className={`grid min-w-0 gap-2 border-2 p-3 text-left sm:p-4 ${copyQuantity === quantity ? "border-primary bg-primary text-foreground" : "border-foreground/40 bg-card"}`}>
                      <span><strong className="text-2xl sm:text-3xl">{quantity}</strong> 張</span>
                      {priced ? <><span className="text-xs">每張 {formatTwd(priced.unitCents)}</span><span className="break-words text-sm font-bold">{formatTwd(priced.totalCents)}</span></> : <span className="text-xs">請先完成規格</span>}
                    </button>;
                  })}
                </div>
              </section>
            </fieldset>
          ) : (
            <div className="grid gap-8">
              <section id="artwork" className="grid gap-4">
                <h2 ref={stageHeading} tabIndex={-1} className="text-2xl font-black">交稿</h2>
                <p id="artwork-help" className="text-sm leading-7">一次一個 PDF、PNG 或 JPG，最大 20 MB。多色請在同一份 PDF 標示各色分版。實際印色可能與螢幕有差異，並有輕微套印偏差。</p>
                <div className="grid min-w-0 gap-4 border-2 border-dashed border-foreground/40 bg-card p-5 sm:p-7">
                  <label htmlFor="artwork-file" className="font-bold">{file ? "更換稿件" : "選擇稿件"}</label>
                  <Input id="artwork-file" disabled={locked} type="file" accept="application/pdf,image/png,image/jpeg" aria-describedby={fileError ? "artwork-help artwork-error" : "artwork-help"} aria-invalid={Boolean(fileError)} onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
                  {file ? <div className="flex min-w-0 items-start justify-between gap-3"><div className="min-w-0"><p className="break-all font-bold">{file.name}</p><p className="mt-1 text-xs">{(file.size / 1024 / 1024).toFixed(2)} MB</p></div><button type="button" disabled={locked} className="shrink-0 text-sm underline" onClick={() => { chooseFile(null); const input = document.getElementById("artwork-file") as HTMLInputElement | null; if (input) input.value = ""; }}>移除</button></div> : <p className="text-sm">尚未選擇稿件</p>}
                  {fileError ? <p id="artwork-error" role="alert" className="text-sm font-bold text-destructive">{fileError}</p> : null}
                  {previewUrl ? <PngFrame alt={artworkAlt(file?.name)} src={previewUrl} className="aspect-[4/3] max-w-sm" /> : file ? <p className="text-sm">PDF 已選取。</p> : null}
                </div>
              </section>
              <section className="grid gap-4 border-t border-foreground/20 pt-7">
                <h2 className="text-2xl font-black">會員與付款</h2>
                {loading ? <p role="status">正在確認會員身分…</p> : user ? (
                  <div className="border border-foreground/20 bg-card p-4"><p className="break-all font-bold">{user.displayName}</p><p className="break-all text-sm">{user.email}</p></div>
                ) : (
                  <div className="border-2 border-foreground bg-card p-5 sm:p-6">
                    <MemberAuthForm inline returnTo="/orders/new" beforeExternalAuth={() => saveOrderDraft({ paperSize, customWidth, customHeight, selectedColors, copyQuantity, method, file })} />
                  </div>
                )}
                <div className="grid gap-2" role="group" aria-label="付款方式">
                  <p className="text-sm font-bold">付款方式</p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" disabled={submitting} aria-pressed={method === "stripe"} variant={method === "stripe" ? "default" : "outline"} className={method === "stripe" ? "text-foreground" : ""} onClick={() => setMethod("stripe")}>Stripe</Button>
                    {paymeReady ? <Button type="button" disabled={submitting} aria-pressed={method === "payme"} variant={method === "payme" ? "default" : "outline"} className={method === "payme" ? "text-foreground" : ""} onClick={() => setMethod("payme")}>PayMe</Button> : null}
                  </div>
                </div>
              </section>
              {!createdOrderId ? <button type="button" disabled={submitting} onClick={() => changeStage("specifications")} className="w-fit py-2 font-bold underline underline-offset-4">返回修改規格</button> : null}
            </div>
          )}
        </div>

        <aside id="order-summary" aria-labelledby="order-summary-heading" className="grid min-w-0 gap-5 bg-secondary p-5 text-secondary-foreground sm:p-6 lg:sticky lg:top-[calc(var(--site-header,0px)+1rem)]">
          <h2 id="order-summary-heading" className="text-xl font-black">印單摘要</h2>
          {createdOrderId ? <div className="grid gap-2 border border-secondary-foreground/40 p-4 text-sm"><p>訂單已建立，可繼續付款。</p><Link href={`/orders/${createdOrderId}`} className="font-bold underline">查看訂單</Link></div> : null}
          <dl className="grid gap-3 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><dt>紙張</dt><dd className="font-bold">{paperLabel}</dd></div>
            <div className="flex justify-between gap-2"><dt>墨色</dt><dd className="flex flex-wrap items-center justify-end gap-2"><span>{selectedColors.length} 色</span>{pickedColors.map((color) => <span key={color.id} title={color.name} aria-label={color.name} className="size-5 border border-white/80" style={{ backgroundColor: color.hex }} />)}</dd></div>
            <div className="flex justify-between gap-2"><dt>印量</dt><dd className="font-bold">{copyQuantity} 張</dd></div>
            {stage === "checkout" ? <div className="grid gap-1"><dt>稿件</dt><dd className="break-all font-bold">{file?.name ?? "尚未選擇"}</dd></div> : null}
          </dl>
          {quote ? <dl className="grid gap-2 border-t border-white/30 pt-4 text-sm">
            <div className="flex justify-between gap-2"><dt>開版費</dt><dd>{formatTwd(quote.setupFeeCents)}</dd></div>
            <div className="flex justify-between gap-2"><dt>紙張</dt><dd>{formatTwd(quote.paperChargeCents)}</dd></div>
            <div className="flex justify-between gap-2"><dt>墨色</dt><dd>{formatTwd(quote.inkChargeCents)}</dd></div>
          </dl> : null}
          <div className="border-t border-white/30 pt-4" aria-live="polite"><p className="text-sm">應付總額</p><p className="mt-1 break-words text-3xl font-black tabular-nums">{quote ? formatTwd(quote.revenueCents) : "請完成規格"}</p></div>
          {quoteError ? <p className="text-sm leading-6 text-accent">{quoteError}</p> : null}
          {error ? <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm font-bold leading-7 text-accent">{error}</p> : null}
          {stage === "specifications" ? <Button className="h-auto min-h-12 whitespace-normal py-3 text-base text-foreground" disabled={locked} onClick={() => changeStage("checkout")}>下一步：交稿與付款</Button> : (
            <Button className="h-auto min-h-12 whitespace-normal py-3 text-base text-foreground" disabled={restoringDraft || submitting || loading || !user || !file || !quoteInput || (method === "payme" && !paymeReady)} onClick={() => void submit()}>
              {createdOrderId && !submitting ? "繼續付款" : submitLabel(submitting, method, paymeReady)}
            </Button>
          )}
          {stage === "checkout" && !user && !loading ? <p className="text-sm leading-6">登入會員並選擇稿件後即可付款。</p> : null}
        </aside>
      </div>
    </main>
  );
}

function priceFor(input: QuoteInput, copyQuantity: number) {
  const sized = { ...input, copyQuantity };
  return {
    unitCents: paperPricePerCopyCents(sized) + input.inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS,
    totalCents: quoteOrder(sized).revenueCents,
  };
}

function toInkColorCount(count: number): InkColorCount | null {
  switch (count) {
    case 1:
    case 2:
    case 3:
      return count;
    default:
      return null;
  }
}

function submitLabel(submitting: boolean, method: CheckoutMethod, paymeReady: boolean): string {
  if (submitting) return "送出中…";
  switch (method) {
    case "payme":
      return paymeReady ? "建立訂單並前往 PayMe" : "待設定";
    case "stripe":
      return "建立訂單並前往付款";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

