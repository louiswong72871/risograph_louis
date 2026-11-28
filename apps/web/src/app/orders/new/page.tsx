"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

import { InkSwatch } from "@/components/ink-swatch";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { formatTwd } from "@/lib/money";
import type { CheckoutMethod } from "@/lib/payme";
import {
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  PAPER_PRICE_PER_COPY_CENTS,
  quoteOrder,
  validateQuoteInput,
} from "@/lib/pricing";
import type { InkColorCount, PaperSize } from "@/lib/types";

const PAPER_FRAMES: { size: PaperSize; mm: string }[] = [
  { size: "A4", mm: "210×297" },
  { size: "A3", mm: "297×420" },
  { size: "B5", mm: "176×250" },
  { size: "B4", mm: "250×353" },
];
const MAX_INK_COLORS = 3;
const COPY_QUANTITIES = [10, 50, 100] as const;

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const optionsRef = useRef<HTMLDivElement>(null);
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<PaperSize>("A4");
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
  });
  const quote = parsedQuote.ok ? quoteOrder(parsedQuote.value) : null;
  const quoteError = parsedQuote.ok ? null : parsedQuote.error;
  const paper = PAPER_FRAMES.find((item) => item.size === paperSize) ?? PAPER_FRAMES[0];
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
            { autoAlpha: 0, y: 32 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.8,
              ease: "power2.inOut",
              stagger: 0.08,
              scrollTrigger: {
                trigger: panel,
                start: "top 80%",
                toggleActions: "play reverse play reverse",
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
            paperSize,
            inkColorCount,
            copyQuantity,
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
    <main className="mx-auto grid max-w-6xl items-start gap-12 px-6 md:grid-cols-[minmax(0,1.4fr)_24rem]">
      <div ref={optionsRef}>
        <section className="order-option flex min-h-dvh flex-col">
          <OptionHeading title="紙張" pageTitle />
          <div className="grid grid-cols-2 gap-4 py-8 sm:grid-cols-4">
            {PAPER_FRAMES.map((item) => {
              const selected = paperSize === item.size;
              return (
                <button
                  key={item.size}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setPaperSize(item.size)}
                  className={`order-option-item grid aspect-square place-content-center border-2 border-foreground ${selected ? "bg-accent shadow-[4px_4px_0_#111111]" : "bg-card"}`}
                >
                  <span className="text-2xl font-black">{item.size}</span>
                  <span className="text-xs font-black">{item.mm}</span>
                </button>
              );
            })}
          </div>
        </section>
        <section className="order-option flex min-h-dvh flex-col">
          <OptionHeading title="墨色" note="最多 3" />
          <div className="grid grid-cols-2 gap-4 py-8">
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
          {colorMessage ? <p className="text-sm font-black">{colorMessage}</p> : null}
        </section>
        <section className="order-option flex min-h-dvh flex-col">
          <OptionHeading title="印量" />
          <div className="grid gap-4 py-8 sm:grid-cols-3">
            {COPY_QUANTITIES.map((quantity) => {
              const selected = copyQuantity === quantity;
              const priced = inkColorCount ? priceFor(paperSize, inkColorCount, quantity) : null;
              return (
                <button
                  key={quantity}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCopyQuantity(quantity)}
                  className={`order-option-item grid gap-2 border-2 border-foreground p-5 text-left ${selected ? "bg-accent shadow-[4px_4px_0_#111111]" : "bg-card"}`}
                >
                  <span className="text-4xl font-black">{quantity}</span>
                  <span className="text-xs font-black">張</span>
                  {priced ? (
                    <>
                      <span className="text-sm font-black">每張 {formatTwd(priced.unitCents)}</span>
                      <span className="text-lg font-black">{formatTwd(priced.totalCents)}</span>
                    </>
                  ) : (
                    <span className="text-sm font-black">請先選墨色</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
        <section className="order-option flex min-h-dvh flex-col">
          <OptionHeading title="稿件" />
          <div className="grid gap-4 py-8">
            <span className="order-option-item flex gap-2 text-xs font-black">
              <span className="border-2 border-foreground px-2 py-1">PDF</span>
              <span className="border-2 border-foreground px-2 py-1">PNG</span>
              <span className="border-2 border-foreground px-2 py-1">JPG</span>
            </span>            <Input
              className="order-option-item"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <PngFrame alt={artworkAlt(file?.name)} src={previewUrl} className="order-option-item aspect-[4/3] max-w-sm" />
          </div>
        </section>
      </div>
      <aside className="my-16 grid h-fit gap-6 border-2 border-foreground bg-card p-6 md:sticky md:top-[var(--site-header,0px)] md:my-0">
        <h2 className="text-2xl font-black">訂單摘要</h2>
        <dl className="grid gap-5">
          <div className="grid gap-1 border-t-2 border-foreground pt-4">
            <dt className="text-xs font-black tracking-[0.16em]">紙張</dt>
            <dd className="text-base font-black">
              {paper.size} · {paper.mm}
            </dd>
          </div>
          <div className="grid gap-2 border-t-2 border-foreground pt-4">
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
          <div className="grid gap-1 border-t-2 border-foreground pt-4">
            <dt className="text-xs font-black tracking-[0.16em]">印量</dt>
            <dd className="text-base font-black">{copyQuantity} 張</dd>
          </div>
          {quote && inkColorCount ? (
            <div className="grid gap-1 border-t-2 border-foreground pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">每張</dt>
              <dd className="text-base font-black">{formatTwd(unitPriceCents(paperSize, inkColorCount))}</dd>
            </div>
          ) : null}
          <div className="grid gap-1 border-t-2 border-foreground pt-4">
            <dt className="text-xs font-black tracking-[0.16em]">稿件</dt>
            <dd className="truncate text-base font-black">{file ? file.name : "未選稿件"}</dd>
          </div>
        </dl>
        {quoteError ? <p className="text-sm text-destructive">{quoteError}</p> : null}
        {quote ? (
          <p className="border-t-2 border-foreground pt-4 text-2xl font-black">合計 {formatTwd(quote.revenueCents)}</p>
        ) : null}
        {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        {needLogin ? (
          <div className="grid gap-3">
            <p className="text-sm font-black">請先登入，登入後再送出這張印單。</p>
            <Button asChild>
              <Link href="/login?next=/orders/new">登入</Link>
            </Button>
          </div>
        ) : null}
        <div className="grid gap-2 border-t-2 border-foreground pt-4">
          <p className="text-xs font-black tracking-[0.16em]">付款</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant={method === "stripe" ? "accent" : "outline"} onClick={() => setMethod("stripe")}>
              Stripe
            </Button>
            <Button type="button" variant={method === "payme" ? "accent" : "outline"} onClick={() => setMethod("payme")}>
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
      </aside>
    </main>
  );
}

function OptionHeading({
  title,
  note,
  pageTitle = false,
}: {
  title: string;
  note?: string;
  pageTitle?: boolean;
}) {
  const Title = pageTitle ? "h1" : "h2";
  return (
    <div className="sticky top-[var(--site-header,0px)] z-10 -mx-6 border-b-2 border-foreground bg-background px-6 py-4">
      <p className="text-xs font-black tracking-[0.18em]">印單</p>
      <Title className="text-3xl font-black">{title}</Title>
      {note ? <p className="mt-1 text-sm">{note}</p> : null}
    </div>
  );
}

function unitPriceCents(paperSize: PaperSize, inkColorCount: InkColorCount): number {
  return PAPER_PRICE_PER_COPY_CENTS[paperSize] + inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS;
}

function priceFor(paperSize: PaperSize, inkColorCount: InkColorCount, copyQuantity: number) {
  return {
    unitCents: unitPriceCents(paperSize, inkColorCount),
    totalCents: quoteOrder({ paperSize, inkColorCount, copyQuantity }).revenueCents,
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

