"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

<<<<<<< HEAD
import { MemberAuthForm } from "@/components/member-auth-form";
import { artworkAlt, PngFrame } from "@/components/png-frame";
=======
import { RisoDrop } from "@/components/riso-drop";
>>>>>>> origin/main
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_EN } from "@/lib/brand";
import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
<<<<<<< HEAD
import { formatTwd } from "@/lib/money";
import { clearOrderDraft, loadOrderDraft, saveOrderDraft } from "@/lib/order-draft";
import { validateUploadRequest } from "@/lib/upload-validation";
import type { CheckoutMethod } from "@/lib/payme";
=======
import { formatHkd } from "@/lib/money";
import {
  PICKUP_EXAMPLE_ADDRESS,
  fulfillmentMethodLabel,
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  type FulfillmentMethod,
} from "@/lib/fulfill-choice";
import {
  defaultFulfillAtOneWeek,
  formatHongKongDateTime,
  hongKongDateTimeLocalDefault,
  hongKongDateTimeLocalMin,
  parseFulfillAt,
} from "@/lib/fulfill-time";
import type { CheckoutMethod } from "@/lib/payme";
import { rememberGuestOrderToken } from "@/lib/guest-access-client";
import {
  CONFIGURATOR_SECTIONS,
  COPY_QUANTITIES,
  INK_COLOR_COUNTS,
  PAPER_CHIP_SIZES,
  STANDARD_PAPER_MM,
  artworkSlotsForColors,
  canStartCheckout,
  isArtworkSectionComplete,
  isFulfillmentSectionComplete,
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
>>>>>>> origin/main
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
<<<<<<< HEAD
  const [stage, setStage] = useState<"specifications" | "checkout">("specifications");
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
=======
  const scrollerRef = useRef<HTMLDivElement>(null);
  const currentSectionRef = useRef<ConfiguratorSectionId>("paper");
  const completedRef = useRef<Partial<Record<ConfiguratorSectionId, boolean>>>({});
  const [currentSection, setCurrentSection] = useState<ConfiguratorSectionId>("paper");
>>>>>>> origin/main
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState(String(DEFAULT_PAPER.width));
  const [customHeight, setCustomHeight] = useState(String(DEFAULT_PAPER.height));
  const [inkColorCount, setInkColorCount] = useState<InkColorCount>(2);
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>([]);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [artworkFiles, setArtworkFiles] = useState<Partial<Record<InkColorId, File>>>({});
  const [colorMessage, setColorMessage] = useState<string | null>(null);
<<<<<<< HEAD
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [restoringDraft, setRestoringDraft] = useState(true);
  const [draftMessage, setDraftMessage] = useState<string | null>(null);
  const submitLock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const inkColorCount = toInkColorCount(selectedColors.length);
=======
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [fulfillAddress, setFulfillAddress] = useState("");
  const [fulfillAddressEdited, setFulfillAddressEdited] = useState(false);
  const [fulfillAtLocal, setFulfillAtLocal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

>>>>>>> origin/main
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
  const mailSendOutIso = defaultFulfillAtOneWeek().toISOString();
  const parsedFulfillAt =
    fulfillmentMethod === "mail"
      ? ({ ok: true as const, iso: mailSendOutIso })
      : parseFulfillAt(fulfillAtLocal);
  const fulfillAtIso = parsedFulfillAt.ok ? parsedFulfillAt.iso : "";
  const draft: OrderWizardDraft = {
    paperSize,
    customWidth,
    customHeight,
    inkColorCount,
    inkColorIds: selectedColors,
    copyQuantity,
    artworkByColor: artworkByColorFromFiles(artworkFiles),
    signedIn: Boolean(user),
    fulfillmentMethod,
    fulfillAddress,
    fulfillAt: fulfillAtIso,
    guestName,
    guestEmail,
    guestPhone,
    checkoutMethod: "stripe",
  };
  const stripeReady = canStartCheckout({ ...draft, checkoutMethod: "stripe" }, paymeReady);
  const paymeCheckoutReady = canStartCheckout({ ...draft, checkoutMethod: "payme" }, paymeReady);

  useEffect(() => {
<<<<<<< HEAD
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
=======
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
>>>>>>> origin/main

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
    inkColorCount,
    selectedColors,
    copyQuantity,
    artworkFiles,
    fulfillmentMethod,
    fulfillAddress,
    fulfillAtLocal,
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

<<<<<<< HEAD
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
=======
  function choosePaper(size: PaperChipSize) {
    const mm = STANDARD_PAPER_MM[size];
    setPaperSize(size);
    setCustomWidth(String(mm.width));
    setCustomHeight(String(mm.height));
    setError(null);
    maybeAdvance("paper", true);
  }

  function changeDimension(field: "width" | "height", value: string) {
    const width = field === "width" ? value : customWidth;
    const height = field === "height" ? value : customHeight;
    if (field === "width") setCustomWidth(value);
    else setCustomHeight(value);
    setPaperSize(paperSizeForDimensions(width, height));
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
>>>>>>> origin/main
      setError(null);
    }
    maybeAdvance("artwork", isArtworkSectionComplete(selectedColors, artworkByColorFromFiles(nextFiles)));
  }

  function chooseFulfillment(method: FulfillmentMethod) {
    setFulfillmentMethod(method);
    setError(null);
    let nextLocal = fulfillAtLocal;
    if (fulfillmentNeedsCustomerTime(method)) {
      if (!nextLocal) {
        nextLocal = hongKongDateTimeLocalDefault();
        setFulfillAtLocal(nextLocal);
      }
    } else {
      nextLocal = "";
      setFulfillAtLocal("");
    }
    const parsed = fulfillmentNeedsCustomerTime(method) ? parseFulfillAt(nextLocal) : { ok: true as const, iso: "" };
    maybeAdvance(
      "fulfillment",
      isFulfillmentSectionComplete(method, parsed.ok ? parsed.iso || nextLocal : nextLocal),
      {
        signedIn: Boolean(user),
        fulfillmentMethod: method,
      },
    );
  }

  function changeFulfillAt(value: string) {
    setFulfillAtLocal(value);
    const parsed = parseFulfillAt(value);
    setError(parsed.ok || value === "" ? null : parsed.error);
    maybeAdvance("fulfillment", isFulfillmentSectionComplete(fulfillmentMethod, parsed.ok ? parsed.iso : value), {
      signedIn: Boolean(user),
      fulfillmentMethod,
    });
  }

  async function submit(checkoutMethod: CheckoutMethod) {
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
    submitLock.current = true;
    setSubmitting(true);
    setError(null);
    try {
      let orderId = createdOrderId;
      if (!orderId) {
        const uploaded = [];
        for (const plate of plates) {
          uploaded.push({ id: plate.id, file: plate.file, presign: await presignAndUpload(plate.file, "artwork") });
        }
        const primaryUpload = uploaded[0];
        if (!primaryUpload?.presign.objectKey) throw new Error("無法準備上傳。");
        if (uploaded.some((item) => !item.presign.objectKey)) throw new Error("無法準備上傳。");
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
            fileName: primary.file.name,
            contentType: contentTypeForUpload(primary.file, "artwork"),
            sizeBytes: primary.file.size,
            objectKey: primaryUpload.presign.objectKey,
            plates: uploaded.map((item) => ({
              colorId: item.id,
              fileName: item.file.name,
              contentType: contentTypeForUpload(item.file, "artwork"),
              sizeBytes: item.file.size,
              objectKey: item.presign.objectKey,
            })),
            fulfillmentMethod,
            fulfillAddress: fulfillmentNeedsAddress(fulfillmentMethod) ? fulfillAddress.trim() : null,
            fulfillAt: fulfillAtIso,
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
<<<<<<< HEAD
        await clearOrderDraft().catch(() => {
          // A local cleanup failure must not discard a successfully created order.
          setDraftMessage("訂單已建立；本機暫存未能清除，使用完畢後請清除網站資料。");
        });
=======
        if (created.guestAccessToken) rememberGuestOrderToken(orderId, created.guestAccessToken);
>>>>>>> origin/main
      }
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, method: checkoutMethod }),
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

<<<<<<< HEAD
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
=======
  const paperLabel =
    paperSize === "custom"
      ? quoteInput?.widthMm != null && quoteInput.heightMm != null
        ? `自訂 · ${quoteInput.widthMm}×${quoteInput.heightMm} mm`
        : customWidth.trim() && customHeight.trim()
          ? `自訂 · ${customWidth.trim()}×${customHeight.trim()} mm`
          : "自訂"
      : paper
        ? `${paper.label} · ${paper.mm}`
        : "未選";

  const artworkSummary =
    artworkSlots.length === 0
      ? "未選墨色"
      : artworkSlots.every((slot) => artworkFiles[slot.id])
        ? `${artworkSlots.map((slot) => slot.name).join("、")} 各一份`
        : artworkSlots.map((slot) => `${slot.name}${artworkFiles[slot.id] ? " 已選" : " 未選"}`).join("、");

  const fulfillAtSummary = parsedFulfillAt.ok
    ? `${fulfillmentMethod === "mail" ? "寄出 " : ""}${formatHongKongDateTime(parsedFulfillAt.iso)}`
    : null;
  const fulfillmentSummary = fulfillmentMethod
    ? [
        fulfillmentNeedsAddress(fulfillmentMethod) && fulfillAddress.trim()
          ? `${fulfillmentMethodLabel(fulfillmentMethod)} · ${fulfillAddress.trim()}`
          : fulfillmentMethodLabel(fulfillmentMethod),
        fulfillAtSummary,
      ]
        .filter(Boolean)
        .join(" · ")
    : fulfillAtSummary ?? "未選";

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
            <SectionHeading title="紙張。選擇尺寸。" />
            <div className="grid min-h-0 flex-1 grid-cols-2 content-center items-stretch gap-5 sm:grid-cols-4">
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
            <div className="mt-6 grid max-w-xl shrink-0 gap-3">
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
              <p className="text-sm font-medium">單位：mm。選紙種會帶入，也可自行輸入。</p>
              {quoteError && paperSize === "custom" ? (
                <p className="text-sm font-black text-destructive">{quoteError}</p>
              ) : null}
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
          <SectionHeading title="交收。選擇方式和時間。" />
          <div className="grid gap-3 sm:grid-cols-3">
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
            <button
              type="button"
              aria-pressed={fulfillmentMethod === "mail"}
              onClick={() => chooseFulfillment("mail")}
              className={`min-h-14 border-2 px-4 text-base font-black ${
                fulfillmentMethod === "mail"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-foreground bg-card"
              }`}
            >
              郵寄到地址
            </button>
          </div>
          {fulfillmentMethod === "pickup" ? <p className="mt-4 text-sm">{PICKUP_EXAMPLE_ADDRESS}</p> : null}
          {fulfillmentMethod === "mail" ? (
            <p className="mt-4 text-sm">郵寄不需選時間；寄出時間會自動定為下單後一星期。</p>
          ) : null}
          {fulfillmentNeedsCustomerTime(fulfillmentMethod) ? (
            <label className="mt-5 grid max-w-xl gap-2 text-sm font-black" htmlFor="fulfill-at">
              交收時間
              <Input
                id="fulfill-at"
                type="datetime-local"
                required
                min={hongKongDateTimeLocalMin()}
                value={fulfillAtLocal}
                onChange={(event) => changeFulfillAt(event.target.value)}
              />
              <span className="font-medium text-muted-foreground">最早可選下單後 5 個工作天；預設為一星期後。</span>
            </label>
          ) : null}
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
              {fulfillmentNeedsAddress(fulfillmentMethod) ? (
                <label className="grid gap-2 text-sm font-black" htmlFor="fulfill-address">
                  {fulfillmentMethod === "mail" ? "郵寄地址" : "面交地址"}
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
>>>>>>> origin/main
  );
}

function priceFor(input: QuoteInput, copyQuantity: number) {
  const sized = { ...input, copyQuantity };
  return {
    unitCents: paperPricePerCopyCents(sized) + input.inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS,
    totalCents: quoteOrder(sized).revenueCents,
  };
}
