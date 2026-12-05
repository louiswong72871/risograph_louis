"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { RisoDrop } from "@/components/riso-drop";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_EN } from "@/lib/brand";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { formatHkd } from "@/lib/money";
import { PICKUP_EXAMPLE_ADDRESS, fulfillmentMethodLabel, type FulfillmentMethod } from "@/lib/fulfill-choice";
import type { CheckoutMethod } from "@/lib/payme";
import { rememberGuestOrderToken } from "@/lib/guest-access-client";
import {
  NO_SELECTABLE_PAPER_MESSAGE,
  quoteFieldsFromPaperStock,
  type PublicPaperOption,
} from "@/lib/paper-catalog";
import {
  CONFIGURATOR_SECTIONS,
  COPY_QUANTITIES,
  INK_COLOR_COUNTS,
  PAPER_CHIP_SIZES,
  STANDARD_PAPER_MM,
  artworkSlotsForColors,
  canStartCheckout,
  isArtworkSectionComplete,
  isInkSectionComplete,
  isQuantitySectionComplete,
  limitSelectedInks,
  needsOrderDetailsSection,
  nextConfiguratorSection,
  paperSizeForDimensions,
  shouldAutoAdvanceSection,
  toInkColorCount,
  toggleSelectedInk,
  type ConfiguratorSectionId,
  type OrderArtworkInput,
  type OrderWizardDraft,
  type PaperChipSize,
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

const PAPER_OPTIONS: {
  size: PaperChipSize;
  label: string;
  mm: string;
  src: string;
  alt: string;
}[] = [
  { size: "A3", label: "A3", mm: "297×420", src: "/paper-sizes/paper-a3.webp", alt: "母版上的一張 A3" },
  { size: "A4", label: "A4", mm: "210×297", src: "/paper-sizes/paper-a4.webp", alt: "並排的兩張 A4" },
  { size: "A5", label: "A5", mm: "148×210", src: "/paper-sizes/paper-a5.webp", alt: "四張 A5" },
  { size: "A6", label: "A6", mm: "105×148", src: "/paper-sizes/paper-a6.webp", alt: "八張 A6" },
];

const DEFAULT_PAPER = STANDARD_PAPER_MM.A4;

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

function artworkInput(file: File): OrderArtworkInput {
  return {
    fileName: file.name,
    contentType: contentTypeForUpload(file, "artwork"),
    sizeBytes: file.size,
  };
}

function artworkByColorFromFiles(files: Partial<Record<InkColorId, File>>): OrderWizardDraft["artworkByColor"] {
  const next: OrderWizardDraft["artworkByColor"] = {};
  for (const [id, file] of Object.entries(files) as [InkColorId, File | undefined][]) {
    if (file) next[id] = artworkInput(file);
  }
  return next;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const currentSectionRef = useRef<ConfiguratorSectionId>("paper");
  const completedRef = useRef<Partial<Record<ConfiguratorSectionId, boolean>>>({});
  const [currentSection, setCurrentSection] = useState<ConfiguratorSectionId>("paper");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [paperStockId, setPaperStockId] = useState("");
  const [paperOptions, setPaperOptions] = useState<PublicPaperOption[] | null>(null);
  const [paperCatalogError, setPaperCatalogError] = useState<string | null>(null);
  const [customWidth, setCustomWidth] = useState(String(DEFAULT_PAPER.width));
  const [customHeight, setCustomHeight] = useState(String(DEFAULT_PAPER.height));
  const [inkColorCount, setInkColorCount] = useState<InkColorCount>(2);
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>([]);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [artworkFiles, setArtworkFiles] = useState<Partial<Record<InkColorId, File>>>({});
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [fulfillAddress, setFulfillAddress] = useState("");
  const [fulfillAddressEdited, setFulfillAddressEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

  const parsedQuote = validateQuoteInput({
    paperSize,
    inkColorCount,
    copyQuantity,
    widthMm: paperSize === "custom" ? customWidth : null,
    heightMm: paperSize === "custom" ? customHeight : null,
  });
  const quoteInput = parsedQuote.ok ? parsedQuote.value : null;
  const quote = quoteInput ? quoteOrder(quoteInput) : null;
  const quoteError = parsedQuote.ok ? null : parsedQuote.error;
  const paper = PAPER_OPTIONS.find((item) => item.size === paperSize);
  const pickedColors = selectedColors.flatMap((id) => {
    const color = INK_COLORS.find((item) => item.id === id);
    return color ? [color] : [];
  });
  const artworkSlots = artworkSlotsForColors(selectedColors);
  const paymeReady = Boolean(config?.integrations.payme);
  const showDetails = needsOrderDetailsSection({ signedIn: Boolean(user), fulfillmentMethod });
  const draft: OrderWizardDraft = {
    paperSize,
    paperStockId,
    customWidth,
    customHeight,
    inkColorCount,
    inkColorIds: selectedColors,
    copyQuantity,
    artworkByColor: artworkByColorFromFiles(artworkFiles),
    signedIn: Boolean(user),
    fulfillmentMethod,
    fulfillAddress,
    guestName,
    guestEmail,
    guestPhone,
    checkoutMethod: "stripe",
  };
  const hasSelectablePaper = Boolean(paperOptions && paperOptions.length > 0);
  const stripeReady = !hasSelectablePaper
    ? { ok: false as const, error: paperCatalogError ?? NO_SELECTABLE_PAPER_MESSAGE }
    : canStartCheckout({ ...draft, checkoutMethod: "stripe" }, paymeReady);
  const paymeCheckoutReady = !hasSelectablePaper
    ? { ok: false as const, error: paperCatalogError ?? NO_SELECTABLE_PAPER_MESSAGE }
    : canStartCheckout({ ...draft, checkoutMethod: "payme" }, paymeReady);

  useEffect(() => {
    currentSectionRef.current = currentSection;
  }, [currentSection]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(min-width: 1024px)");
    const apply = () => {
      root.classList.toggle("order-config-lock", media.matches);
      root.classList.toggle("order-config-mobile", !media.matches);
    };
    apply();
    media.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      root.classList.remove("order-config-lock", "order-config-mobile");
    };
  }, []);

  useEffect(() => {
    if (fulfillAddressEdited) return;
    const stored = user?.address?.trim();
    if (stored) setFulfillAddress(stored);
  }, [user, fulfillAddressEdited]);


  useEffect(() => {
    let cancelled = false;
    fetch("/api/paper")
      .then(async (response) => {
        const body = (await response.json()) as { papers?: PublicPaperOption[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "無法讀取可選紙種。");
        if (!cancelled) {
          setPaperOptions(body.papers ?? []);
          setPaperCatalogError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setPaperOptions([]);
          setPaperCatalogError(caught instanceof Error ? caught.message : "無法讀取可選紙種。");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setCreatedOrderId(null);
  }, [
    paperSize,
    paperStockId,
    customWidth,
    customHeight,
    inkColorCount,
    selectedColors,
    copyQuantity,
    artworkFiles,
    fulfillmentMethod,
    fulfillAddress,
    guestName,
    guestEmail,
    guestPhone,
  ]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const nodes = CONFIGURATOR_SECTIONS.map((section) => document.getElementById(`order-section-${section.id}`)).filter(
      (node): node is HTMLElement => Boolean(node),
    );
    if (nodes.length === 0) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => right.intersectionRatio - left.intersectionRatio)[0];
        const id = visible?.target.getAttribute("data-order-section");
        if (id && (CONFIGURATOR_SECTIONS as readonly { id: string }[]).some((section) => section.id === id)) {
          setCurrentSection(id as ConfiguratorSectionId);
        }
      },
      {
        root: desktop.matches ? scroller : null,
        threshold: [0.45, 0.7, 1],
      },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [showDetails]);

  function scrollToSection(section: ConfiguratorSectionId) {
    const node = document.getElementById(`order-section-${section}`);
    if (!node) return;
    const reduced = prefersReducedMotion();
    const scroller = scrollerRef.current;
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    if (desktop && scroller) {
      const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  function maybeAdvance(
    section: ConfiguratorSectionId,
    isComplete: boolean,
    context?: { signedIn: boolean; fulfillmentMethod: FulfillmentMethod | null },
  ) {
    const should = shouldAutoAdvanceSection({
      section,
      currentSection: currentSectionRef.current,
      wasComplete: Boolean(completedRef.current[section]),
      isComplete,
    });
    completedRef.current[section] = isComplete;
    if (!should) return;
    const next = nextConfiguratorSection(section, context ?? { signedIn: Boolean(user), fulfillmentMethod });
    if (!next) return;
    scrollToSection(next);
  }

  function choosePaper(size: PaperChipSize) {
    const mm = STANDARD_PAPER_MM[size];
    setPaperSize(size);
    setCustomWidth(String(mm.width));
    setCustomHeight(String(mm.height));
    setPaperStockId((current) => {
      const selected = (paperOptions ?? []).find((item) => item.id === current);
      return selected && selected.size === size ? current : "";
    });
    setError(null);
    maybeAdvance("paper", false);
  }

  function choosePaperStock(option: PublicPaperOption) {
    const fields = quoteFieldsFromPaperStock(option);
    setPaperStockId(option.id);
    setPaperSize(fields.paperSize);
    if (fields.widthMm) setCustomWidth(fields.widthMm);
    if (fields.heightMm) setCustomHeight(fields.heightMm);
    setError(null);
    maybeAdvance("paper", true);
  }

  function changeDimension(field: "width" | "height", value: string) {
    const width = field === "width" ? value : customWidth;
    const height = field === "height" ? value : customHeight;
    if (field === "width") setCustomWidth(value);
    else setCustomHeight(value);
    const nextSize = paperSizeForDimensions(width, height);
    setPaperSize(nextSize);
    setPaperStockId((current) => {
      const selected = (paperOptions ?? []).find((item) => item.id === current);
      if (!selected) return "";
      if (selected.size === "custom") return current;
      if (nextSize === selected.size) return current;
      if (nextSize === "custom" && (selected.size === "B4" || selected.size === "B5")) return current;
      return "";
    });
  }

  function changeInkCount(count: InkColorCount) {
    setInkColorCount(count);
    setSelectedColors((current) => limitSelectedInks(current, count));
    setColorMessage(null);
  }

  function toggleColor(id: InkColorId) {
    const result = toggleSelectedInk(selectedColors, id, inkColorCount);
    setSelectedColors(result.selected);
    setColorMessage(result.error ?? null);
    maybeAdvance("inks", isInkSectionComplete(inkColorCount, result.selected));
  }

  function chooseQuantity(quantity: number) {
    setCopyQuantity(quantity);
    maybeAdvance("quantity", isQuantitySectionComplete(quantity));
  }

  function chooseArtwork(id: InkColorId, file: File | null) {
    const nextFiles = { ...artworkFiles };
    if (file) nextFiles[id] = file;
    else delete nextFiles[id];
    setArtworkFiles(nextFiles);
    if (file) {
      const checked = validateUploadRequest(artworkInput(file));
      setError(checked.ok ? null : checked.error);
    } else {
      setError(null);
    }
    maybeAdvance("artwork", isArtworkSectionComplete(selectedColors, artworkByColorFromFiles(nextFiles)));
  }

  function chooseFulfillment(method: FulfillmentMethod) {
    setFulfillmentMethod(method);
    setError(null);
    maybeAdvance("fulfillment", true, { signedIn: Boolean(user), fulfillmentMethod: method });
  }

  async function submit(checkoutMethod: CheckoutMethod) {
    if (!paperOptions || paperOptions.length === 0) {
      setError(paperCatalogError ?? NO_SELECTABLE_PAPER_MESSAGE);
      return;
    }
    const checkoutReady = canStartCheckout({ ...draft, checkoutMethod }, paymeReady);
    if (!checkoutReady.ok) {
      setError(checkoutReady.error);
      return;
    }
    const plates = selectedColors.flatMap((id) => {
      const file = artworkFiles[id];
      return file ? [{ id, file }] : [];
    });
    const counted = toInkColorCount(inkColorCount);
    if (!counted || plates.length !== selectedColors.length || !fulfillmentMethod || !parsedQuote.ok) {
      setError("請先完成印刷條件和訂購資料，再到付款。");
      return;
    }
    const primary = plates[0];
    if (!primary) {
      setError("請為每個專色上傳稿件（PDF 或 AI）。");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let orderId = createdOrderId;
      if (!orderId) {
        const uploaded = [];
        for (const plate of plates) {
          uploaded.push(await presignAndUpload(plate.file, "artwork"));
        }
        const presign = uploaded[0];
        if (!presign?.objectKey) throw new Error("無法準備上傳。");
        const orderResponse = await fetch("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            paperSize: parsedQuote.value.paperSize,
            paperStockId,
            widthMm: parsedQuote.value.widthMm,
            heightMm: parsedQuote.value.heightMm,
            inkColorCount: parsedQuote.value.inkColorCount,
            inkColorIds: selectedColors,
            copyQuantity: parsedQuote.value.copyQuantity,
            fileName: primary.file.name,
            contentType: contentTypeForUpload(primary.file, "artwork"),
            sizeBytes: primary.file.size,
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
        body: JSON.stringify({ orderId, method: checkoutMethod }),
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

  const selectedPaper = (paperOptions ?? []).find((item) => item.id === paperStockId) ?? null;
  const sizeLabel =
    paperSize === "custom"
      ? quoteInput?.widthMm != null && quoteInput.heightMm != null
        ? `自訂 · ${quoteInput.widthMm}×${quoteInput.heightMm} mm`
        : customWidth.trim() && customHeight.trim()
          ? `自訂 · ${customWidth.trim()}×${customHeight.trim()} mm`
          : "自訂"
      : paper
        ? `${paper.label} · ${paper.mm}`
        : "未選";
  const paperLabel = selectedPaper ? `${selectedPaper.label} · ${sizeLabel}` : sizeLabel;

  const artworkSummary =
    artworkSlots.length === 0
      ? "未選墨色"
      : artworkSlots.every((slot) => artworkFiles[slot.id])
        ? `${artworkSlots.map((slot) => slot.name).join("、")} 各一份`
        : artworkSlots.map((slot) => `${slot.name}${artworkFiles[slot.id] ? " 已選" : " 未選"}`).join("、");

  const fulfillmentSummary = fulfillmentMethod
    ? fulfillmentMethod === "meetup" && fulfillAddress.trim()
      ? `${fulfillmentMethodLabel(fulfillmentMethod)} · ${fulfillAddress.trim()}`
      : fulfillmentMethodLabel(fulfillmentMethod)
    : "未選";

  return (
    <main className="order-configurator lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden">
      <div
        ref={scrollerRef}
        className="order-config-scroller min-w-0 flex-1 lg:min-h-0 lg:overflow-y-auto lg:scroll-smooth lg:snap-y lg:snap-mandatory"
      >
        <section
          id="order-section-paper"
          data-order-section="paper"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
          <h1 className="misregister-lg mt-3 text-5xl font-black leading-[0.9] md:text-6xl">建立印單</h1>
          <div className="mt-8 flex min-h-0 flex-1 flex-col">
            <SectionHeading title="紙張。選擇紙種與尺寸。" />
            <div className="grid gap-4">
              <div>
                <p className="text-sm font-black">可選紙種</p>
                {paperOptions === null && !paperCatalogError ? (
                  <p className="mt-2 text-sm font-medium">正在讀取可選紙種…</p>
                ) : null}
                {paperCatalogError ? (
                  <p className="mt-2 text-sm font-black text-destructive">{paperCatalogError}</p>
                ) : null}
                {paperOptions && paperOptions.length === 0 ? (
                  <p className="mt-2 text-sm font-black text-destructive">{NO_SELECTABLE_PAPER_MESSAGE}</p>
                ) : null}
                {paperOptions && paperOptions.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {paperOptions.map((item) => {
                      const selected = paperStockId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => choosePaperStock(item)}
                          className={`min-h-11 border-2 px-3 py-2 text-sm font-black ${
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-foreground bg-card"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
              <div className="grid min-h-0 grid-cols-2 content-center items-stretch gap-5 sm:grid-cols-4">
                {PAPER_OPTIONS.map((item) => {
                  const selected = paperSize === item.size;
                  return (
                    <button
                      key={item.size}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => choosePaper(item.size)}
                      className="flex min-h-0 w-full flex-col items-center gap-3 bg-transparent p-0 text-center"
                    >
                      <span
                        className={`relative block w-full max-h-full min-h-36 aspect-[1600/1122] sm:min-h-44 ${selected ? "border-2 border-primary" : "border-2 border-transparent"}`}
                      >
                        <Image
                          src={item.src}
                          alt={item.alt}
                          fill
                          unoptimized
                          sizes="(min-width: 1024px) 20vw, 45vw"
                          className="object-contain"
                        />
                      </span>
                      <span className={`text-base font-black ${selected ? "text-primary" : ""}`}>{item.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="grid max-w-xl shrink-0 gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-2 text-sm font-black" htmlFor="custom-width-mm">
                    寬
                    <Input
                      id="custom-width-mm"
                      inputMode="numeric"
                      min={CUSTOM_MIN_SIDE_MM}
                      step={1}
                      type="number"
                      value={customWidth}
                      onChange={(event) => changeDimension("width", event.target.value)}
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-black" htmlFor="custom-height-mm">
                    高
                    <Input
                      id="custom-height-mm"
                      inputMode="numeric"
                      min={CUSTOM_MIN_SIDE_MM}
                      step={1}
                      type="number"
                      value={customHeight}
                      onChange={(event) => changeDimension("height", event.target.value)}
                    />
                  </label>
                </div>
                <p className="text-sm font-medium">單位：mm。選紙種會帶入，也可自行輸入。結帳前必須選可選紙種。</p>
                {!paperStockId && paperOptions && paperOptions.length > 0 ? (
                  <p className="text-sm font-black text-destructive">請選擇可選的紙種。</p>
                ) : null}
                {quoteError && paperSize === "custom" ? (
                  <p className="text-sm font-black text-destructive">{quoteError}</p>
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <section
          id="order-section-inks"
          data-order-section="inks"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <SectionHeading title="墨色。選擇專色。" />
          <div className="grid grid-cols-3 gap-3">
            {INK_COLOR_COUNTS.map((count) => {
              const selected = inkColorCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => changeInkCount(count)}
                  className={`min-h-14 border-2 px-4 text-base font-black ${
                    selected ? "border-primary bg-primary text-primary-foreground" : "border-foreground bg-card"
                  }`}
                >
                  {count} 色
                </button>
              );
            })}
          </div>
          <p className="mt-4 text-sm font-medium">
            已選 {selectedColors.length} 色，最多 {inkColorCount} 色。
          </p>
          <div className="mt-5 grid grid-cols-2 gap-0 sm:grid-cols-4">
            {INK_COLORS.map((color) => {
              const selected = selectedColors.includes(color.id);
              return (
                <button
                  key={color.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${color.classic} ${color.name} ${color.hex}`}
                  onClick={() => toggleColor(color.id)}
                  className="relative aspect-square min-h-[7rem] text-center text-lg font-black"
                  style={{ backgroundColor: color.hex, color: color.label }}
                >
                  {selected ? (
                    <span className="absolute inset-2 border-2 border-white/90" aria-hidden />
                  ) : null}
                  <span className="relative">{color.name}</span>
                </button>
              );
            })}
          </div>
          {colorMessage ? <p className="mt-3 text-sm font-black">{colorMessage}</p> : null}
        </section>

        <section
          id="order-section-quantity"
          data-order-section="quantity"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <SectionHeading title="印量。選擇張數。" />
          <div className="grid gap-5 sm:grid-cols-3">
            {COPY_QUANTITIES.map((quantity) => {
              const selected = copyQuantity === quantity;
              const priced = quoteInput ? priceFor(quoteInput, quantity) : null;
              return (
                <RisoDrop key={quantity} active={selected}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => chooseQuantity(quantity)}
                    className={`flex min-h-[11rem] w-full flex-col items-start bg-card p-5 text-left ${selected ? "border-2 border-primary bg-primary text-primary-foreground" : "border-2 border-foreground"}`}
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
                      <span className="mt-auto pt-6 text-sm font-black">
                        {PAPER_CHIP_SIZES.includes(paperSize as PaperChipSize) || paperSize === "custom"
                          ? "請先選墨色"
                          : "請先填尺寸"}
                      </span>
                    )}
                  </button>
                </RisoDrop>
              );
            })}
          </div>
        </section>

        <section
          id="order-section-artwork"
          data-order-section="artwork"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <SectionHeading title="稿件。每色一份。" />
          {artworkSlots.length === 0 ? (
            <p className="text-sm font-medium">請先在上一節選好專色，再為每個顏色上傳稿件。</p>
          ) : (
            <div className="grid gap-4">
              {artworkSlots.map((slot) => {
                const file = artworkFiles[slot.id];
                return (
                  <label
                    key={slot.id}
                    className="grid gap-2 border-2 border-foreground bg-card px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                  >
                    <span className="text-base font-black">稿件 · {slot.name}</span>
                    <span className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-medium">{file ? file.name : "選擇稿件"}</span>
                      <Input
                        type="file"
                        accept=".pdf,.ai,application/pdf,application/postscript,application/illustrator"
                        className="max-w-xs cursor-pointer border-0 bg-transparent p-0 shadow-none ring-0"
                        onChange={(event) => {
                          chooseArtwork(slot.id, event.target.files?.[0] ?? null);
                        }}
                      />
                    </span>
                  </label>
                );
              })}
              <p className="text-sm font-medium">每個專色一份 PDF 或 Adobe Illustrator（.ai）。</p>
            </div>
          )}
        </section>

        <section
          id="order-section-fulfillment"
          data-order-section="fulfillment"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <SectionHeading title="交收。選擇方式。" />
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={fulfillmentMethod === "pickup"}
              onClick={() => chooseFulfillment("pickup")}
              className={`min-h-14 border-2 px-4 text-base font-black ${
                fulfillmentMethod === "pickup"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-foreground bg-card"
              }`}
            >
              到店自取
            </button>
            <button
              type="button"
              aria-pressed={fulfillmentMethod === "meetup"}
              onClick={() => chooseFulfillment("meetup")}
              className={`min-h-14 border-2 px-4 text-base font-black ${
                fulfillmentMethod === "meetup"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-foreground bg-card"
              }`}
            >
              面交
            </button>
          </div>
          {fulfillmentMethod === "pickup" ? <p className="mt-4 text-sm">{PICKUP_EXAMPLE_ADDRESS}</p> : null}
        </section>

        {showDetails ? (
          <section
            id="order-section-details"
            data-order-section="details"
            className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
          >
            <SectionHeading title="訂購資料。" />
            <div className="grid max-w-xl gap-5">
              {!user ? (
                <>
                  <p className="text-sm">
                    還沒有帳號的話，建議先
                    <Link href="/login?next=/orders/new" className="mx-1 underline">
                      建立會員
                    </Link>
                    ，之後可以查看自己的訂單。也可以不註冊，只為這張訂單留下稱呼、電郵和電話，方便通知。這不是帳號，之後不能用來查單。
                  </p>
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
                </>
              ) : null}
              {fulfillmentMethod === "meetup" ? (
                <label className="grid gap-2 text-sm font-black" htmlFor="fulfill-address">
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
            </div>
          </section>
        ) : null}
      </div>

      <aside className="bg-secondary text-secondary-foreground lg:flex lg:h-full lg:w-[22rem] lg:shrink-0 lg:flex-col lg:overflow-y-auto">
        <div className="grid gap-6 px-6 py-8">
          <h2 className="text-2xl font-black">已選項目</h2>
          <dl className="grid gap-5">
            <SummaryRow label="紙張" value={paperLabel} />
            <div className="grid gap-2 border-t border-white/35 pt-4">
              <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
              <dd className="flex flex-wrap gap-2">
                {pickedColors.length === 0 ? <p className="text-sm font-black">未選墨色</p> : null}
                {pickedColors.map((color) => (
                  <span
                    key={color.id}
                    className="inline-flex items-center px-2 py-1 text-xs font-black"
                    style={{
                      backgroundColor: color.hex,
                      color: color.label,
                      boxShadow: "inset 0 0 0 2px #ffffff",
                    }}
                  >
                    {color.name}
                  </span>
                ))}
              </dd>
            </div>
            <SummaryRow label="印量" value={`${copyQuantity} 張`} />
            <SummaryRow label="稿件" value={artworkSummary} />
            <SummaryRow label="交收" value={fulfillmentSummary} />
            {!user ? (
              <>
                <SummaryRow label="稱呼" value={guestName.trim() || "未填"} />
                <SummaryRow label="電郵" value={guestEmail.trim() || "未填"} />
                <SummaryRow label="電話" value={guestPhone.trim() || "未填"} />
              </>
            ) : null}
          </dl>
          {quoteError ? <p className="text-sm font-black">{quoteError}</p> : null}
          {quote && quoteInput ? (
            <p className="border-t border-white/35 pt-4">
              <span className="block text-2xl font-black">合計 {formatHkd(quote.revenueCents)}</span>
              <span className="mt-1 block text-sm font-black">
                每張 {formatHkd(priceFor(quoteInput, copyQuantity).unitCents)}
              </span>
            </p>
          ) : (
            <p className="border-t border-white/35 pt-4 text-2xl font-black">合計 —</p>
          )}
          {error ? <p className="text-sm font-bold">{error}</p> : null}
          {!stripeReady.ok && !error ? <p className="text-sm font-bold">{stripeReady.error}</p> : null}
          <div className="grid gap-3">
            <Button
              type="button"
              size="lg"
              className="w-full rounded-none"
              disabled={submitting || loading || !stripeReady.ok}
              onClick={() => void submit("stripe")}
            >
              {submitting ? "送出中…" : "Stripe 付款"}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="w-full rounded-none border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background"
              disabled={submitting || loading || !paymeCheckoutReady.ok}
              onClick={() => void submit("payme")}
            >
              {submitting ? "送出中…" : paymeReady ? "前往 PayMe" : "PayMe 待設定"}
            </Button>
          </div>
        </div>
      </aside>
    </main>
  );
}

function SectionHeading({ title }: { title: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-3xl font-black md:text-4xl">{title}</h2>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 border-t border-white/35 pt-4">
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
