"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { InkSwatch } from "@/components/ink-swatch";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { RisoDrop } from "@/components/riso-drop";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_EN, STUDIO_TAGLINE } from "@/lib/brand";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { formatHkd } from "@/lib/money";
import { PICKUP_EXAMPLE_ADDRESS, fulfillmentMethodLabel, type FulfillmentMethod } from "@/lib/fulfill-choice";
import type { CheckoutMethod } from "@/lib/payme";
import { rememberGuestOrderToken } from "@/lib/guest-access-client";
import {
  canStartCheckout,
  COPY_QUANTITIES,
  goToNextOrderStep,
  goToPreviousOrderStep,
  ORDER_STEPS,
  paymentControlsVisible,
  validateOrderDetails,
  validatePrintConditions,
  type OrderStepId,
  type OrderWizardDraft,
} from "@/lib/order-steps";
import {
  CUSTOM_MIN_SIDE_MM,
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  paperPricePerCopyCents,
  quoteOrder,
  validateQuoteInput,
  type QuoteInput,
} from "@/lib/pricing";
import { contentTypeForUpload, validateUploadRequest } from "@/lib/upload-validation";
import type { InkColorCount, OrderablePaperSize } from "@/lib/types";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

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

type SummaryTheme = { bg: string; fg: string };

const SUMMARY_THEMES: SummaryTheme[] = [
  { bg: "#1957D3", fg: "#FEFAF1" },
  { bg: "#F8DF3F", fg: "#0A2163" },
  { bg: "#43C2C6", fg: "#0A2163" },
  { bg: "#FF6C2F", fg: "#FEFAF1" },
  { bg: "#00A95C", fg: "#FEFAF1" },
  { bg: "#765BA7", fg: "#FEFAF1" },
  { bg: "#F15060", fg: "#FEFAF1" },
  { bg: "#FF3B92", fg: "#FEFAF1" },
];

function themeFromBg(bg: string): SummaryTheme {
  const hex = bg.replace("#", "");
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return { bg, fg: luma > 0.55 ? "#0A2163" : "#FEFAF1" };
}

function themeFromInk(id: InkColorId): SummaryTheme {
  return themeFromBg(INK_COLORS.find((color) => color.id === id)?.hex ?? "#0A2163");
}

function nextSummaryTheme(current: SummaryTheme): SummaryTheme {
  const index = SUMMARY_THEMES.findIndex((theme) => theme.bg.toLowerCase() === current.bg.toLowerCase());
  return SUMMARY_THEMES[(index + 1) % SUMMARY_THEMES.length];
}


async function presignAndUpload(file: File, kind: "artwork" | "proof") {
  const contentType = contentTypeForUpload(file, kind);
  const presignResponse = await fetch("/api/uploads/presign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ fileName: file.name, contentType, sizeBytes: file.size, kind }),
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
    if (!uploadResponse.ok) throw new Error(kind === "proof" ? "完稿預覽上傳失敗。" : "檔案上傳失敗。");
  }
  return presign;
}

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const optionsRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<OrderStepId>(1);
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>(["black"]);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [file, setFile] = useState<File | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [fulfillAddress, setFulfillAddress] = useState("");
  const [fulfillAddressEdited, setFulfillAddressEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryTheme, setSummaryTheme] = useState<SummaryTheme>(themeFromInk("black"));
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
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
  const paymeReady = Boolean(config?.integrations.payme);
  const draft: OrderWizardDraft = {
    step,
    paperSize,
    customWidth,
    customHeight,
    inkColorCount: selectedColors.length,
    copyQuantity,
    file: file
      ? { fileName: file.name, contentType: contentTypeForUpload(file, "artwork"), sizeBytes: file.size }
      : null,
    proofFile: proofFile
      ? { fileName: proofFile.name, contentType: contentTypeForUpload(proofFile, "proof"), sizeBytes: proofFile.size }
      : null,
    signedIn: Boolean(user),
    fulfillmentMethod,
    fulfillAddress,
    guestName,
    guestEmail,
    guestPhone,
    checkoutMethod: method,
  };
  const showPayment = paymentControlsVisible(step);
  const canAdvance =
    step === 1
      ? validatePrintConditions(draft).ok
      : step === 2
        ? validatePrintConditions(draft).ok && validateOrderDetails(draft).ok
        : false;

  useEffect(() => {
    if (!proofFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(proofFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [proofFile]);

  useEffect(() => {
    if (fulfillAddressEdited) return;
    const stored = user?.address?.trim();
    if (stored) setFulfillAddress(stored);
  }, [user, fulfillAddressEdited]);

  useEffect(() => {
    setCreatedOrderId(null);
  }, [
    paperSize,
    customWidth,
    customHeight,
    selectedColors,
    copyQuantity,
    file,
    proofFile,
    fulfillmentMethod,
    fulfillAddress,
    guestName,
    guestEmail,
    guestPhone,
  ]);

  useGSAP(
    () => {
      const motion = gsap.matchMedia();
      motion.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.utils.toArray<HTMLElement>(".order-option").forEach((panel) => {
          gsap.fromTo(
            panel.querySelectorAll(".order-option-item"),
            { y: 24 },
            {
              y: 0,
              duration: 0.8,
              ease: "power2.inOut",
              stagger: 0.08,
              scrollTrigger: {
                trigger: panel,
                start: "top 85%",
                toggleActions: "play none none none",
              },
            },
          );
        });
      });
      return () => motion.revert();
    },
    { scope: optionsRef, dependencies: [step] },
  );

  function cycleSummaryTheme() {
    setSummaryTheme((current) => nextSummaryTheme(current));
  }

  function toggleColor(id: InkColorId) {
    if (selectedColors.includes(id)) {
      const remaining = selectedColors.filter((color) => color !== id);
      setColorMessage(null);
      setSelectedColors(remaining);
      const fallback = remaining[remaining.length - 1];
      if (fallback) setSummaryTheme(themeFromInk(fallback));
      else cycleSummaryTheme();
      return;
    }
    if (selectedColors.length >= MAX_INK_COLORS) {
      setColorMessage("最多三色。");
      return;
    }
    setColorMessage(null);
    setSelectedColors([...selectedColors, id]);
    setSummaryTheme(themeFromInk(id));
  }

  function goNext() {
    const result = goToNextOrderStep(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setStep(result.draft.step);
    cycleSummaryTheme();
  }

  function goBack() {
    setError(null);
    setStep(goToPreviousOrderStep(draft).step);
    cycleSummaryTheme();
  }

  async function submit() {
    const checkoutReady = canStartCheckout(draft, paymeReady);
    if (!checkoutReady.ok) {
      setError(checkoutReady.error);
      return;
    }
    if (!inkColorCount || !file || !fulfillmentMethod || !parsedQuote.ok) {
      setError("請先完成前面的步驟，再到付款。");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let orderId = createdOrderId;
      if (!orderId) {
        const presign = await presignAndUpload(file, "artwork");
        if (proofFile) {
          await presignAndUpload(proofFile, "proof");
        }
        const orderResponse = await fetch("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            paperSize: parsedQuote.value.paperSize,
            widthMm: parsedQuote.value.widthMm,
            heightMm: parsedQuote.value.heightMm,
            inkColorCount: parsedQuote.value.inkColorCount,
            inkColorIds: selectedColors,
            copyQuantity: parsedQuote.value.copyQuantity,
            fileName: file.name,
            contentType: contentTypeForUpload(file, "artwork"),
            sizeBytes: file.size,
            objectKey: presign.objectKey,
            fulfillmentMethod,
            fulfillAddress: fulfillmentMethod === "meetup" ? fulfillAddress.trim() : null,
            ...(user
              ? {}
              : { guestName: guestName.trim(), guestEmail: guestEmail.trim(), guestPhone: guestPhone.trim() }),
          }),
        });
        const created = (await orderResponse.json()) as {
          error?: string;
          order?: { id: string };
          guestAccessToken?: string;
        };
        if (!orderResponse.ok || !created.order) throw new Error(created.error ?? "建立訂單失敗。");
        orderId = created.order.id;
        setCreatedOrderId(orderId);
        if (created.guestAccessToken) rememberGuestOrderToken(orderId, created.guestAccessToken);
      }
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, method }),
      });
      const checkout = (await checkoutResponse.json()) as { error?: string; url?: string | null; demo?: boolean };
      if (!checkoutResponse.ok) throw new Error(checkout.error ?? "無法結帳。");
      if (checkout.url) {
        window.location.href = checkout.url;
        return;
      }
      router.push(`/orders/${orderId}?checkout=${checkout.demo ? "demo" : "success"}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "送出失敗。");
    } finally {
      setSubmitting(false);
    }
  }

  const paperLabel =
    paper.size === "custom"
      ? quoteInput?.widthMm != null && quoteInput.heightMm != null
        ? `自訂 · ${quoteInput.widthMm}×${quoteInput.heightMm} mm`
        : "自訂"
      : `${paper.label} · ${paper.mm}`;

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-stretch">
      <div ref={optionsRef} className="page-pad pb-16 pt-10">
        <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
        <h1 className="misregister-lg mt-3 max-w-4xl text-6xl font-black leading-[0.9] md:text-8xl">建立印單</h1>
        <p className="mt-4 max-w-xl">{STUDIO_TAGLINE}</p>
        <StepIndicator current={step} accent={summaryTheme.bg} />
        {step === 1 ? (
          <>
            <section className="order-option border-t-2 border-foreground py-8">
              <SectionHeading title="紙張" />
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
                {PAPER_OPTIONS.map((item) => {
                  const selected = paperSize === item.size;
                  return (
                    <button
                      key={item.size}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setPaperSize(item.size);
                        cycleSummaryTheme();
                      }}
                      className="order-option-item flex flex-col items-center gap-3 bg-transparent p-0 text-center"
                    >
                      <RisoDrop active={selected} color={summaryTheme.bg} className="h-36 w-full sm:h-44" contentClassName="h-full">
                        <span className="relative block h-36 w-full sm:h-44">
                          <Image
                            src={item.src}
                            alt={item.alt}
                            fill
                            unoptimized
                            sizes="(min-width: 1024px) 16vw, 40vw"
                            className="object-contain"
                          />
                        </span>
                      </RisoDrop>
                      <span
                        className={`flex flex-col items-center gap-0.5 pb-1 ${selected ? "border-b-2" : "border-b-2 border-transparent"}`}
                        style={selected ? { borderColor: summaryTheme.bg, color: summaryTheme.bg } : undefined}
                      >
                        <span className="text-base font-black">{item.label}</span>
                        {item.mm ? (
                          <span className="text-sm font-medium">{item.mm.replace("×", " × ")} mm</span>
                        ) : customWidth.trim() && customHeight.trim() ? (
                          <span className="text-sm font-medium">{customWidth.trim()} × {customHeight.trim()} mm</span>
                        ) : (
                          <span className="text-sm font-medium">請輸入寬 × 高</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              {paperSize === "custom" ? (
                <div className="mt-6 grid max-w-xl gap-3">
                  <p className="text-base font-black">請輸入寬和高（mm）</p>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="grid gap-2 text-sm font-black" htmlFor="custom-width-mm">
                      寬（mm）
                      <Input
                        id="custom-width-mm"
                        inputMode="numeric"
                        min={CUSTOM_MIN_SIDE_MM}
                        step={1}
                        type="number"
                        value={customWidth}
                        onChange={(event) => setCustomWidth(event.target.value)}
                      />
                    </label>
                    <label className="grid gap-2 text-sm font-black" htmlFor="custom-height-mm">
                      高（mm）
                      <Input
                        id="custom-height-mm"
                        inputMode="numeric"
                        min={CUSTOM_MIN_SIDE_MM}
                        step={1}
                        type="number"
                        value={customHeight}
                        onChange={(event) => setCustomHeight(event.target.value)}
                      />
                    </label>
                  </div>
                  {quoteError && paperSize === "custom" ? (
                    <p className="text-sm font-black text-destructive">{quoteError}</p>
                  ) : null}
                </div>
              ) : null}
            </section>
            <section className="order-option border-t-2 border-foreground py-8">
              <SectionHeading title="墨色" />
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 lg:gap-8">
                {INK_COLORS.map((color) => {
                  const selected = selectedColors.includes(color.id);
                  return (
                    <button
                      key={color.id}
                      type="button"
                      aria-pressed={selected}
                      aria-label={`${color.classic} ${color.name} ${color.hex}`}
                      onClick={() => toggleColor(color.id)}
                      className="order-option-item"
                    >
                      <InkSwatch
                        name={color.name}
                        classic={color.classic}
                        hex={color.hex}
                        label={color.label}
                        selected={selected}
                        order={selected ? selectedColors.indexOf(color.id) + 1 : null}
                      />
                    </button>
                  );
                })}
              </div>
              {colorMessage ? <p className="mt-3 text-sm font-black">{colorMessage}</p> : null}
            </section>
            <section className="order-option border-t-2 border-foreground py-8">
              <SectionHeading title="印量" />
              <div className="grid gap-5 sm:grid-cols-3">
                {COPY_QUANTITIES.map((quantity) => {
                  const selected = copyQuantity === quantity;
                  const priced = quoteInput ? priceFor(quoteInput, quantity) : null;
                  return (
                    <RisoDrop key={quantity} active={selected} color={summaryTheme.bg}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setCopyQuantity(quantity);
                          cycleSummaryTheme();
                        }}
                        className={`order-option-item flex min-h-[11rem] w-full flex-col items-start bg-card p-5 text-left ${selected ? "border-4 border-foreground" : "border-2 border-foreground"}`}
                      >
                        <span className="flex items-baseline gap-2">
                          <span className="text-4xl font-black leading-none">{quantity}</span>
                          <span className="text-base font-black">張</span>
                        </span>
                        {priced ? (
                          <span className="mt-auto flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-6">
                            <span className="text-lg font-black">{formatHkd(priced.totalCents)}</span>
                            <span className="text-sm font-black">每張 {formatHkd(priced.unitCents)}</span>
                          </span>
                        ) : (
                          <span className="mt-auto pt-6 text-sm font-black">{inkColorCount ? "請先填尺寸" : "請先選墨色"}</span>
                        )}
                      </button>
                    </RisoDrop>
                  );
                })}
              </div>
            </section>
            <section className="order-option border-t-2 border-foreground py-8">
              <SectionHeading title="稿件" />
              <div className="grid gap-4">
                <label className="order-option-item grid gap-3 border-2 border-foreground bg-card p-4">
                  <span className="text-base font-black">分色稿（PDF / Adobe Illustrator）</span>
                  <span className="text-sm font-medium">每個專色獨立一層。</span>
                  <Input
                    type="file"
                    accept=".pdf,.ai,application/pdf,application/postscript,application/illustrator"
                    onChange={(event) => {
                      const next = event.target.files?.[0] ?? null;
                      setFile(next);
                      if (!next) return;
                      const checked = validateUploadRequest({
                        fileName: next.name,
                        contentType: contentTypeForUpload(next, "artwork"),
                        sizeBytes: next.size,
                      });
                      setError(checked.ok ? null : checked.error);
                    }}
                  />
                </label>
                <label className="order-option-item grid gap-3 border-2 border-foreground bg-card p-4">
                  <span className="text-base font-black">完稿預覽（PNG）</span>
                  <span className="text-sm font-medium">用作最終效果參考，可上傳 PNG 或 JPG。</span>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                    onChange={(event) => {
                      const next = event.target.files?.[0] ?? null;
                      setProofFile(next);
                      if (!next) return;
                      const checked = validateUploadRequest(
                        {
                          fileName: next.name,
                          contentType: contentTypeForUpload(next, "proof"),
                          sizeBytes: next.size,
                        },
                        "proof",
                      );
                      setError(checked.ok ? null : checked.error);
                    }}
                  />
                </label>
                {previewUrl ? <PngFrame alt={artworkAlt(proofFile?.name)} src={previewUrl} className="order-option-item aspect-[4/3] max-w-sm" /> : null}
              </div>
            </section>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <section className="order-option border-t-2 border-foreground py-8">
              <SectionHeading title="交收" />
              <div className="flex flex-wrap gap-5">
                <RisoDrop active={fulfillmentMethod === "pickup"} color={summaryTheme.bg}>
                  <Button
                    type="button"
                    variant={fulfillmentMethod === "pickup" ? "default" : "outline"}
                    style={
                      fulfillmentMethod === "pickup"
                        ? { backgroundColor: summaryTheme.bg, borderColor: summaryTheme.bg, color: summaryTheme.fg }
                        : undefined
                    }
                    onClick={() => {
                      setFulfillmentMethod("pickup");
                      cycleSummaryTheme();
                    }}
                  >
                    到店自取
                  </Button>
                </RisoDrop>
                <RisoDrop active={fulfillmentMethod === "meetup"} color={summaryTheme.bg}>
                  <Button
                    type="button"
                    variant={fulfillmentMethod === "meetup" ? "default" : "outline"}
                    style={
                      fulfillmentMethod === "meetup"
                        ? { backgroundColor: summaryTheme.bg, borderColor: summaryTheme.bg, color: summaryTheme.fg }
                        : undefined
                    }
                    onClick={() => {
                      setFulfillmentMethod("meetup");
                      cycleSummaryTheme();
                    }}
                  >
                    面交
                  </Button>
                </RisoDrop>
              </div>
              {fulfillmentMethod === "pickup" ? <p className="mt-4 text-sm">{PICKUP_EXAMPLE_ADDRESS}</p> : null}
              {fulfillmentMethod === "meetup" ? (
                <label className="mt-4 grid gap-2 text-sm font-black" htmlFor="fulfill-address">
                  面交地址
                  <Input
                    id="fulfill-address"
                    value={fulfillAddress}
                    onChange={(event) => {
                      setFulfillAddressEdited(true);
                      setFulfillAddress(event.target.value);
                    }}
                  />
                </label>
              ) : null}
            </section>
            {!user ? (
              <section className="order-option border-t-2 border-foreground py-8">
                <SectionHeading title="通知資料" />
                <p className="mb-4 max-w-xl text-sm">
                  還沒有帳號的話，建議先
                  <Link href="/login?next=/orders/new" className="mx-1 underline">
                    建立會員
                  </Link>
                  ，之後可以查看自己的訂單。也可以不註冊，只為這張訂單留下稱呼、電郵和電話，方便通知。這不是帳號，之後不能用來查單。
                </p>
                <div className="grid gap-4">
                  <label className="grid gap-2 text-sm font-black" htmlFor="guest-name">
                    稱呼
                    <Input
                      id="guest-name"
                      value={guestName}
                      onChange={(event) => setGuestName(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-black" htmlFor="guest-email">
                    電郵
                    <Input
                      id="guest-email"
                      type="email"
                      value={guestEmail}
                      onChange={(event) => setGuestEmail(event.target.value)}
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-black" htmlFor="guest-phone">
                    電話
                    <Input
                      id="guest-phone"
                      type="tel"
                      value={guestPhone}
                      onChange={(event) => setGuestPhone(event.target.value)}
                    />
                  </label>
                </div>
              </section>
            ) : null}
          </>
        ) : null}
        {step === 3 ? (
          <section className="order-option border-t-2 border-foreground py-8">
            <SectionHeading title="訂單內容" />
            <dl className="grid gap-5 max-w-xl">
              <SummaryItem label="紙張" value={paperLabel} />
              <div className="grid gap-2 border-t-2 border-foreground pt-4">
                <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
                <dd className="grid grid-cols-3 gap-2">
                  {pickedColors.length === 0 ? <p className="col-span-3 text-sm font-black">未選墨色</p> : null}
                  {pickedColors.map((color, index) => (
                    <InkSwatch
                      key={color.id}
                      name={color.name}
                      classic={color.classic}
                      hex={color.hex}
                      label={color.label}
                      compact
                      order={index + 1}
                    />
                  ))}
                </dd>
              </div>
              <SummaryItem label="印量" value={`${copyQuantity} 張`} />
              <SummaryItem label="分色稿" value={file ? file.name : "未選"} />
              <SummaryItem label="完稿預覽" value={proofFile ? proofFile.name : "未選"} />
              <SummaryItem
                label="交收"
                value={
                  fulfillmentMethod
                    ? fulfillmentMethod === "meetup" && fulfillAddress.trim()
                      ? `${fulfillmentMethodLabel(fulfillmentMethod)} · ${fulfillAddress.trim()}`
                      : fulfillmentMethodLabel(fulfillmentMethod)
                    : "未選"
                }
              />
              {!user ? (
                <>
                  <SummaryItem label="稱呼" value={guestName.trim() || "未填"} />
                  <SummaryItem label="電郵" value={guestEmail.trim() || "未填"} />
                  <SummaryItem label="電話" value={guestPhone.trim() || "未填"} />
                </>
              ) : null}
              {quote && quoteInput ? (
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t-2 border-foreground pt-4">
                  <span>
                    <span className="block text-xs font-black tracking-[0.16em]">合計</span>
                    <span className="mt-1 block text-base font-black">{formatHkd(quote.revenueCents)}</span>
                  </span>
                  <span className="text-sm font-black">每張 {formatHkd(priceFor(quoteInput, copyQuantity).unitCents)}</span>
                </div>
              ) : null}
            </dl>
          </section>
        ) : null}
      </div>
      <aside
        className="lg:mt-10 lg:sticky lg:top-[calc(var(--site-header,0px)+2.5rem)] lg:self-start"
        style={{ backgroundColor: summaryTheme.bg, color: summaryTheme.fg }}
      >
        <div className="grid gap-6 px-6 py-8">
          <h2 className="text-2xl font-black">訂單摘要</h2>
          <dl className="grid gap-5">
            <div className="grid gap-1 border-t border-current/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">紙張</dt>
              <dd className="text-base font-black">{paperLabel}</dd>
            </div>
            <div className="grid gap-2 border-t border-current/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
              <dd className="grid grid-cols-3 gap-2">
                {pickedColors.length === 0 ? <p className="col-span-3 text-sm font-black">未選墨色</p> : null}
                {pickedColors.map((color, index) => (
                  <InkSwatch
                    key={color.id}
                    name={color.name}
                    classic={color.classic}
                    hex={color.hex}
                    label={color.label}
                    compact
                    order={index + 1}
                    borderColor="#FFFFFF"
                  />
                ))}
              </dd>
            </div>
            <div className="grid gap-1 border-t border-current/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">印量</dt>
              <dd className="text-base font-black">{copyQuantity} 張</dd>
            </div>
            <div className="grid gap-1 border-t border-current/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">分色稿</dt>
              <dd className="truncate text-base font-black">{file ? file.name : "未選"}</dd>
            </div>
            <div className="grid gap-1 border-t border-current/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">完稿預覽</dt>
              <dd className="truncate text-base font-black">{proofFile ? proofFile.name : "未選"}</dd>
            </div>
            {step >= 2 ? (
              <div className="grid gap-1 border-t border-current/40 pt-4">
                <dt className="text-xs font-black tracking-[0.16em]">交收</dt>
                <dd className="text-base font-black">
                  {fulfillmentMethod ? fulfillmentMethodLabel(fulfillmentMethod) : "未選"}
                </dd>
              </div>
            ) : null}
          </dl>
          {quoteError ? <p className="text-sm font-black">{quoteError}</p> : null}
          {quote && quoteInput ? (
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-current/40 pt-4">
              <span className="text-2xl font-black">合計 {formatHkd(quote.revenueCents)}</span>
              <span className="text-base font-black">每張 {formatHkd(priceFor(quoteInput, copyQuantity).unitCents)}</span>
            </p>
          ) : null}
          {error ? <p className="text-sm font-bold">{error}</p> : null}
          {showPayment ? (
            <div className="grid gap-2 border-t border-current/40 pt-4">
              <p className="text-xs font-black tracking-[0.16em]">付款</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={method === "stripe" ? "default" : "outline"}
                  className={method === "stripe" ? "hover:opacity-90" : "border-current text-current hover:bg-current/10"}
                  style={
                    method === "stripe"
                      ? { backgroundColor: summaryTheme.fg, borderColor: summaryTheme.fg, color: summaryTheme.bg }
                      : undefined
                  }
                  onClick={() => {
                    setMethod("stripe");
                    cycleSummaryTheme();
                  }}
                >
                  Stripe
                </Button>
                <Button
                  type="button"
                  variant={method === "payme" ? "default" : "outline"}
                  className={method === "payme" ? "hover:opacity-90" : "border-current text-current hover:bg-current/10"}
                  style={
                    method === "payme"
                      ? { backgroundColor: summaryTheme.fg, borderColor: summaryTheme.fg, color: summaryTheme.bg }
                      : undefined
                  }
                  onClick={() => {
                    setMethod("payme");
                    cycleSummaryTheme();
                  }}
                >
                  {paymeReady ? "PayMe" : "PayMe 待設定"}
                </Button>
              </div>
            </div>
          ) : null}
          <div className="grid gap-2">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                className="border-current text-current hover:bg-current/10"
                onClick={goBack}
              >
                上一步
              </Button>
            ) : null}
            {step < 3 ? (
              <Button
                type="button"
                disabled={loading || !canAdvance}
                onClick={goNext}
                className="hover:opacity-90"
                style={{ backgroundColor: summaryTheme.fg, borderColor: summaryTheme.fg, color: summaryTheme.bg }}
              >
                下一步
              </Button>
            ) : (
              <Button
                disabled={submitting || loading || (method === "payme" && !paymeReady)}
                onClick={() => void submit()}
                className="hover:opacity-90"
                style={{ backgroundColor: summaryTheme.fg, borderColor: summaryTheme.fg, color: summaryTheme.bg }}
              >
                {submitLabel(submitting, method, paymeReady)}
              </Button>
            )}
          </div>
        </div>
      </aside>
    </main>
  );
}

function StepIndicator({ current, accent }: { current: OrderStepId; accent: string }) {
  return (
    <nav className="mt-8 mb-2" aria-label="下單步驟">
      <ol className="grid grid-cols-3 bg-foreground">
        {ORDER_STEPS.map((item) => {
          const currentStep = item.id === current;
          return (
            <li
              key={item.id}
              aria-current={currentStep ? "step" : undefined}
              className={`border border-foreground bg-card px-3 py-4 sm:px-4 ${currentStep ? "border-4" : ""}`}
              style={currentStep ? { borderColor: accent } : undefined}
            >
              <span
                className="block text-xs font-black tracking-[0.18em]"
                style={{ color: currentStep ? accent : undefined }}
              >
                0{item.id}
              </span>
              <span className="mt-2 block text-sm font-black sm:text-xl">{item.title}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <h2 className="text-3xl font-black">{title}</h2>
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 border-t-2 border-foreground pt-4">
      <dt className="text-xs font-black tracking-[0.16em]">{label}</dt>
      <dd className="text-base font-black">{value}</dd>
    </div>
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
