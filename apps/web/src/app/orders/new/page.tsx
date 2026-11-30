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
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_EN, STUDIO_TAGLINE } from "@/lib/brand";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { formatHkd } from "@/lib/money";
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
const COPY_QUANTITIES = [10, 50, 100] as const;

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const optionsRef = useRef<HTMLDivElement>(null);
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState("");
  const [customHeight, setCustomHeight] = useState("");
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>(["black"]);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!file || (file.type !== "image/png" && file.type !== "image/jpeg")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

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
    { scope: optionsRef },
  );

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

  async function submit() {
    if (!user) {
      setNeedLogin(true);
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
            inkColorIds: selectedColors,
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

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-stretch">
      <div ref={optionsRef} className="page-pad pb-16 pt-10">
        <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
        <h1 className="misregister-lg mt-3 max-w-4xl text-6xl font-black leading-[0.9] md:text-8xl">建立印單</h1>
        <p className="mt-4 max-w-xl">{STUDIO_TAGLINE}</p>
        <section className="order-option border-t-2 border-foreground py-8">
          <SectionHeading index="01" title="紙張" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {PAPER_OPTIONS.map((item) => {
              const selected = paperSize === item.size;
              return (
                <button
                  key={item.size}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPaperSize(item.size)}
                  className={`order-option-item flex flex-col gap-2 bg-card p-2 text-left ${selected ? "border-4 border-primary" : "border-2 border-foreground"}`}
                >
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
                  <span className="text-center text-sm font-black">{item.label}</span>
                </button>
              );
            })}
          </div>
          {paperSize === "custom" ? (
            <div className="mt-4 grid gap-3">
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
              <p className="text-xs font-black">
                整數。每邊至少 {CUSTOM_MIN_SIDE_MM} mm，短邊最多 {CUSTOM_MAX_SHORT_SIDE_MM} mm，長邊最多{" "}
                {CUSTOM_MAX_LONG_SIDE_MM} mm。
              </p>
            </div>
          ) : null}
        </section>
        <section className="order-option border-t-2 border-foreground py-8">
          <SectionHeading index="02" title="墨色" note="最多 3" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                  />
                </button>
              );
            })}
          </div>
          {colorMessage ? <p className="mt-3 text-sm font-black">{colorMessage}</p> : null}
        </section>
        <section className="order-option border-t-2 border-foreground py-8">
          <SectionHeading index="03" title="印量" />
          <div className="grid gap-3 sm:grid-cols-3">
            {COPY_QUANTITIES.map((quantity) => {
              const selected = copyQuantity === quantity;
              const priced = quoteInput ? priceFor(quoteInput, quantity) : null;
              return (
                <button
                  key={quantity}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCopyQuantity(quantity)}
                  className={`order-option-item grid gap-2 bg-card p-5 text-left ${selected ? "border-4 border-primary" : "border-2 border-foreground"}`}
                >
                  <span className="text-4xl font-black">{quantity}</span>
                  <span className="text-xs font-black">張</span>
                  {priced ? (
                    <>
                      <span className="text-sm font-black">每張 {formatHkd(priced.unitCents)}</span>
                      <span className="text-lg font-black">{formatHkd(priced.totalCents)}</span>
                    </>
                  ) : (
                    <span className="text-sm font-black">{inkColorCount ? "請先填尺寸" : "請先選墨色"}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
        <section className="order-option border-t-2 border-foreground py-8">
          <SectionHeading index="04" title="稿件" />
          <div className="grid gap-4">
            <span className="order-option-item flex gap-2 text-xs font-black">
              <span className="border-2 border-foreground bg-card px-2 py-1">PDF</span>
              <span className="border-2 border-foreground bg-card px-2 py-1">PNG</span>
              <span className="border-2 border-foreground bg-card px-2 py-1">JPG</span>
            </span>
            <Input
              className="order-option-item"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <PngFrame alt={artworkAlt(file?.name)} src={previewUrl} className="order-option-item aspect-[4/3] max-w-sm" />
          </div>
        </section>
      </div>
      <aside className="bg-secondary text-secondary-foreground lg:sticky lg:top-[var(--site-header,0px)] lg:self-start">
        <div className="grid gap-6 px-6 py-8">
          <h2 className="text-2xl font-black">訂單摘要</h2>
          <dl className="grid gap-5">
            <div className="grid gap-1 border-t border-[#fefaf1]/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">紙張</dt>
              <dd className="text-base font-black">
                {paper.size === "custom"
                  ? quoteInput?.widthMm != null && quoteInput.heightMm != null
                    ? `自訂 · ${quoteInput.widthMm}×${quoteInput.heightMm} mm`
                    : "自訂"
                  : `${paper.label} · ${paper.mm}`}
              </dd>
            </div>
            <div className="grid gap-2 border-t border-[#fefaf1]/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
              <dd className="grid grid-cols-3 gap-2">
                {pickedColors.length === 0 ? <p className="col-span-3 text-sm font-black">未選墨色</p> : null}
                {pickedColors.map((color) => (
                  <InkSwatch
                    key={color.id}
                    name={color.name}
                    classic={color.classic}
                    hex={color.hex}
                    label={color.label}
                    compact
                  />
                ))}
              </dd>
            </div>
            <div className="grid gap-1 border-t border-[#fefaf1]/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">印量</dt>
              <dd className="text-base font-black">{copyQuantity} 張</dd>
            </div>
            {quoteInput ? (
              <div className="grid gap-1 border-t border-[#fefaf1]/40 pt-4">
                <dt className="text-xs font-black tracking-[0.16em]">每張</dt>
                <dd className="text-base font-black">
                  {formatHkd(
                    paperPricePerCopyCents(quoteInput) +
                      quoteInput.inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS,
                  )}
                </dd>
              </div>
            ) : null}
            <div className="grid gap-1 border-t border-[#fefaf1]/40 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">稿件</dt>
              <dd className="truncate text-base font-black">{file ? file.name : "未選稿件"}</dd>
            </div>
          </dl>
          {quoteError ? <p className="text-sm font-black text-accent">{quoteError}</p> : null}
          {quote ? (
            <p className="border-t border-[#fefaf1]/40 pt-4 text-2xl font-black">合計 {formatHkd(quote.revenueCents)}</p>
          ) : null}
          {error ? <p className="text-sm font-bold text-accent">{error}</p> : null}
          {needLogin ? (
            <div className="grid gap-3">
              <p className="text-sm font-black">請先登入，登入後再送出這張印單。</p>
              <Button asChild>
                <Link href="/login?next=/orders/new">登入</Link>
              </Button>
            </div>
          ) : null}
          <div className="grid gap-2 border-t border-[#fefaf1]/40 pt-4">
            <p className="text-xs font-black tracking-[0.16em]">付款</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={method === "stripe" ? "default" : "outline"}
                className={method === "stripe" ? undefined : "border-secondary-foreground text-secondary-foreground hover:bg-white/10"}
                onClick={() => setMethod("stripe")}
              >
                Stripe
              </Button>
              <Button
                type="button"
                variant={method === "payme" ? "default" : "outline"}
                className={method === "payme" ? undefined : "border-secondary-foreground text-secondary-foreground hover:bg-white/10"}
                onClick={() => setMethod("payme")}
              >
                {paymeReady ? "PayMe" : "PayMe 待設定"}
              </Button>
            </div>
          </div>
          <Button
            disabled={submitting || loading || (method === "payme" && !paymeReady)}
            onClick={() => void submit()}
          >
            {submitLabel(submitting, method, paymeReady)}
          </Button>
        </div>
      </aside>
    </main>
  );
}

function SectionHeading({ index, title, note }: { index: string; title: string; note?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
      <span className="font-display text-3xl text-primary">{index}</span>
      <h2 className="text-3xl font-black">{title}</h2>
      {note ? <p className="text-sm">{note}</p> : null}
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

