"use client";

import Image from "next/image";
import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { RisoDrop } from "@/components/riso-drop";
import { MemberAuthForm } from "@/components/member-auth-form";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { STUDIO_EN } from "@/lib/brand";
import { INK_COLORS, isInkColorId, type InkColorId } from "@/lib/ink-colors";
import { formatHkd } from "@/lib/money";
import {
  PICKUP_EXAMPLE_ADDRESS,
  fulfillmentMethodLabel,
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  parseFulfillmentChoice,
  type FulfillmentMethod,
} from "@/lib/fulfill-choice";
import {
  defaultFulfillAtOneWeek,
  formatHongKongDateTime,
  hongKongDateTimeLocalDefault,
  hongKongDateTimeLocalMin,
  parseFulfillAt,
} from "@/lib/fulfill-time";
import { checkoutDestination, type CheckoutMethod } from "@/lib/payme";
import { rememberGuestOrderToken } from "@/lib/guest-access-client";
import { newGuestOwnerId, parseGuestContact } from "@/lib/guest-order";
import { clearOrderDraft, loadOrderDraft, orderDraftHasChoices, saveOrderDraft, type OrderDraft } from "@/lib/order-draft";
import { refreshBrowserSession } from "@/lib/refresh-browser-session";
import {
  CONFIGURATOR_SECTIONS,
  COPY_QUANTITIES,
  INK_COLOR_COUNTS,
  PAPER_CHIP_SIZES,
  STANDARD_PAPER_MM,
  artworkSlotsForColors,
  canLeaveSpecPage,
  canStartCheckout,
  validateOrderDetails,
  isArtworkSectionComplete,
  isCopyQuantity,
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
import {
  CUSTOM_MIN_SIDE_MM,
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  paperPricePerCopyCents,
  quoteOrder,
  validateQuoteInput,
  type QuoteInput,
} from "@/lib/pricing";
import { contentTypeForUpload, MAX_UPLOAD_ERROR, validateUploadRequest } from "@/lib/upload-validation";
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

async function presignAndUpload(file: File, kind: "artwork" | "proof", signedIn: boolean, guestOwnerId: string) {
  const contentType = contentTypeForUpload(file, kind);
  const checked = validateUploadRequest({ fileName: file.name, contentType, sizeBytes: file.size }, kind);
  if (!checked.ok) throw new Error(checked.error);
  const presignResponse = await fetch("/api/uploads/presign", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType,
      sizeBytes: file.size,
      kind,
      signedIn,
      guestOwnerId: signedIn ? undefined : guestOwnerId,
    }),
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
      credentials: "include",
      headers: presign.headers,
      body: file,
    });
    if (!uploadResponse.ok) {
      let detail = kind === "proof" ? "完稿預覽上傳失敗。" : "檔案上傳失敗。";
      try {
        const body = (await uploadResponse.json()) as { error?: string };
        if (body.error) detail = body.error;
      } catch {
        // Keep the generic message when the response has no JSON error.
      }
      throw new Error(detail);
    }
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

type PreparedPlate = {
  id: InkColorId;
  file: File;
  presign: Awaited<ReturnType<typeof presignAndUpload>>;
};

const LEAVE_ORDER_MESSAGE = "你正在離開這次下單。規格、交收和稿件會留在這個瀏覽器 1 小時，回來後可接續。";
const ORDER_PAYMENT_GUARD = { rsOrderPayment: true };

function isOrderPaymentGuard(state: unknown) {
  if (typeof state !== "object" || state === null || !("rsOrderPayment" in state)) return false;
  return state.rsOrderPayment === true;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function filesFromDraft(artwork: OrderDraft["artwork"]): Partial<Record<InkColorId, File>> {
  const files: Partial<Record<InkColorId, File>> = {};
  for (const id of Object.keys(artwork)) {
    if (!isInkColorId(id)) continue;
    const stored = artwork[id];
    if (!stored) continue;
    files[id] = new File([stored.bytes], stored.name, {
      type: stored.contentType,
      lastModified: stored.lastModified,
    });
  }
  return files;
}

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const guestOwnerId = useRef(newGuestOwnerId());
  const currentSectionRef = useRef<ConfiguratorSectionId>("paper");
  const completedRef = useRef<Partial<Record<ConfiguratorSectionId, boolean>>>({});
  const [currentSection, setCurrentSection] = useState<ConfiguratorSectionId>("paper");
  const [paperSize, setPaperSize] = useState<OrderablePaperSize>("A4");
  const [customWidth, setCustomWidth] = useState(String(DEFAULT_PAPER.width));
  const [customHeight, setCustomHeight] = useState(String(DEFAULT_PAPER.height));
  const [inkColorCount, setInkColorCount] = useState<InkColorCount>(2);
  const [selectedColors, setSelectedColors] = useState<InkColorId[]>([]);
  const [copyQuantity, setCopyQuantity] = useState<(typeof COPY_QUANTITIES)[number]>(50);
  const [artworkFiles, setArtworkFiles] = useState<Partial<Record<InkColorId, File>>>({});
  const [colorMessage, setColorMessage] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod | null>(null);
  const [editedFulfillAddress, setEditedFulfillAddress] = useState<string | null>(null);
  const [fulfillAtLocal, setFulfillAtLocal] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"specs" | "account">("specs");
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [draftNotice, setDraftNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [savedOrder, setSavedOrder] = useState<{ id: string; recordKey: string } | null>(null);
  const uploadTask = useRef<{ key: string; promise: Promise<PreparedPlate[]> } | null>(null);
  const orderTask = useRef<{ key: string; promise: Promise<string> } | null>(null);
  const retainDraft = useRef(true);
  const lockedOrderKey = useRef<string | null>(null);
  const draftQueue = useRef(Promise.resolve());
  const draftSerial = useRef(0);
  const allowLeave = useRef(false);

  const fulfillAddress = editedFulfillAddress ?? user?.address?.trim() ?? "";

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
  const specPage = canLeaveSpecPage(draft);
  const identityReady = Boolean(user) || parseGuestContact({ name: guestName, email: guestEmail, phone: guestPhone }).ok;
  const artworkKey = selectedColors
    .map((id) => {
      const file = artworkFiles[id];
      return file ? `${id}:${file.name}:${file.size}:${file.lastModified}` : `${id}:`;
    })
    .join("|");
  const orderKey = [
    user?.id ?? "",
    paperSize,
    customWidth,
    customHeight,
    String(inkColorCount),
    selectedColors.join(","),
    String(copyQuantity),
    artworkKey,
    fulfillmentMethod ?? "",
    fulfillAddress.trim(),
    fulfillmentMethod === "mail" ? "mail" : fulfillAtLocal,
    user ? "" : guestName.trim(),
    user ? "" : guestEmail.trim(),
    user ? "" : guestPhone.trim(),
  ].join("\n");
  const recordKey = [
    user?.id ?? "",
    paperSize,
    customWidth,
    customHeight,
    String(inkColorCount),
    selectedColors.join(","),
    String(copyQuantity),
    artworkKey,
    user ? "" : guestName.trim(),
    user ? "" : guestEmail.trim(),
    user ? "" : guestPhone.trim(),
  ].join("\n");
  const createdOrderId = savedOrder?.recordKey === recordKey ? savedOrder.id : null;
  const enqueueDraft = useCallback((task: () => Promise<void>) => {
    const run = draftQueue.current.then(task, task);
    draftQueue.current = run.then(() => undefined, () => undefined);
    return run;
  }, []);

  const persistDraftNow = useCallback(async () => {
    const serial = ++draftSerial.current;
    const snapshot = {
      paperSize,
      customWidth,
      customHeight,
      inkColorCount,
      selectedColors,
      copyQuantity,
      fulfillmentMethod,
      fulfillAddress: editedFulfillAddress ?? "",
      fulfillAtLocal,
      guestName,
      guestEmail,
      guestPhone,
      orderId: savedOrder?.recordKey === recordKey ? savedOrder.id : null,
      orderRecordKey: savedOrder?.recordKey === recordKey ? recordKey : "",
      phase,
      artwork: artworkFiles,
    };
    await enqueueDraft(async () => {
      if (serial !== draftSerial.current || !retainDraft.current) return;
      if (!orderDraftHasChoices(snapshot)) {
        await clearOrderDraft();
        return;
      }
      await saveOrderDraft(snapshot);
    });
  }, [artworkFiles, copyQuantity, customHeight, customWidth, editedFulfillAddress, enqueueDraft, fulfillAtLocal, fulfillmentMethod, guestEmail, guestName, guestPhone, inkColorCount, paperSize, phase, recordKey, savedOrder, selectedColors]);

  const persistDraft = useRef<(() => Promise<void>)>(async () => undefined);
  useEffect(() => {
    persistDraft.current = persistDraftNow;
  }, [persistDraftNow]);

  const artworkReady =
    parsedQuote.ok &&
    selectedColors.length === inkColorCount &&
    selectedColors.every((id) => artworkFiles[id] instanceof File);
  const prepareMessage = createdOrderId
    ? "印單已寫入，可繼續選交收和付款。"
    : phase === "account" && identityReady && artworkReady
      ? "正在把印單寫入。"
      : null;

  async function ensureUploads(): Promise<PreparedPlate[]> {
    const key = artworkKey;
    const current = uploadTask.current;
    if (current?.key === key) return current.promise;
    const plates = selectedColors.flatMap((id) => {
      const file = artworkFiles[id];
      return file ? [{ id, file }] : [];
    });
    const promise = (async () => {
      const session = await refreshBrowserSession();
      if (user && session === "signed-out") throw new Error("登入已過期，請重新登入後再送出訂單。");
      const uploaded: PreparedPlate[] = [];
      for (const plate of plates) {
        uploaded.push({
          id: plate.id,
          file: plate.file,
          presign: await presignAndUpload(plate.file, "artwork", Boolean(user), guestOwnerId.current),
        });
      }
      if (uploaded.some((item) => !item.presign.objectKey)) throw new Error("無法準備上傳。");
      return uploaded;
    })();
    uploadTask.current = { key, promise };
    try {
      return await promise;
    } catch (caught) {
      if (uploadTask.current?.promise === promise) uploadTask.current = null;
      throw caught;
    }
  }

  function readyFulfillment(): { method: FulfillmentMethod; address: string | null; fulfillAt: string } | null {
    if (!fulfillmentMethod) return null;
    const choice = parseFulfillmentChoice({ method: fulfillmentMethod, address: fulfillAddress });
    if (!choice.ok) return null;
    if (choice.method === "mail") {
      return { method: choice.method, address: choice.address, fulfillAt: mailSendOutIso };
    }
    if (!parsedFulfillAt.ok) return null;
    return { method: choice.method, address: choice.address, fulfillAt: parsedFulfillAt.iso };
  }

  async function syncFulfillment(orderId: string): Promise<void> {
    const ready = readyFulfillment();
    if (!ready) return;
    const response = await fetch(`/api/orders/${orderId}/fulfillment`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fulfillmentMethod: ready.method,
        fulfillAddress: ready.address,
        fulfillAt: ready.fulfillAt,
      }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? "無法更新交收。");
    }
  }

  async function ensureOrder(): Promise<string> {
    if (createdOrderId) return createdOrderId;
    const key = recordKey;
    const current = orderTask.current;
    if (current?.key === key) return current.promise;
    // The task compares itself with this promise after the first await.
    // eslint-disable-next-line prefer-const
    let promise!: Promise<string>;
    promise = (async () => {
      const uploaded = await ensureUploads();
      if (orderTask.current?.promise !== promise) return "";
      const primary = uploaded[0];
      if (!primary?.presign.objectKey || !parsedQuote.ok) {
        throw new Error("請先完成印刷條件，再寫入印單。");
      }
      const fulfillment = readyFulfillment();
      const orderResponse = await fetch("/api/orders", {
        method: "POST",
        credentials: "include",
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
          objectKey: primary.presign.objectKey,
          plates: uploaded.map((item) => ({
            colorId: item.id,
            fileName: item.file.name,
            contentType: contentTypeForUpload(item.file, "artwork"),
            sizeBytes: item.file.size,
            objectKey: item.presign.objectKey,
            uploadGrant: item.presign.headers?.["x-upload-grant"],
          })),
          ...(fulfillment
            ? {
                fulfillmentMethod: fulfillment.method,
                fulfillAddress: fulfillment.address,
                fulfillAt: fulfillment.fulfillAt,
              }
            : {}),
          guestName: user ? undefined : guestName.trim(),
          guestEmail: user ? undefined : guestEmail.trim(),
          guestPhone: user ? undefined : guestPhone.trim(),
        }),
      });
      const created = (await orderResponse.json()) as {
        error?: string;
        order?: { id: string };
        guestAccessToken?: string;
      };
      if (!orderResponse.ok || !created.order) throw new Error(created.error ?? "建立訂單失敗。");
      if (created.guestAccessToken) rememberGuestOrderToken(created.order.id, created.guestAccessToken);
      if (orderTask.current?.promise === promise) setSavedOrder({ id: created.order.id, recordKey: key });
      lockedOrderKey.current = key;
      return created.order.id;
    })();
    orderTask.current = { key, promise };
    try {
      return await promise;
    } catch (caught) {
      if (orderTask.current?.promise === promise) orderTask.current = null;
      throw caught;
    }
  }

  useEffect(() => {
    if (!user || loading || !artworkReady) return;
    let cancelled = false;
    ensureUploads()
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "檔案上傳失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, loading, artworkReady, artworkKey]);

  useEffect(() => {
    if (phase !== "account" || loading || !identityReady || !artworkReady || !specPage.ok || createdOrderId) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      ensureOrder().catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "建立訂單失敗。");
      });
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phase, loading, identityReady, artworkReady, specPage.ok, createdOrderId, recordKey]);

  useEffect(() => {
    if (!createdOrderId) return;
    const ready = readyFulfillment();
    if (!ready) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      syncFulfillment(createdOrderId).catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "無法更新交收。");
      });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [createdOrderId, fulfillmentMethod, fulfillAddress, fulfillAtLocal]);

  useEffect(() => {
    if (phase !== "account") {
      allowLeave.current = false;
      return;
    }
    if (!isOrderPaymentGuard(history.state)) history.pushState(ORDER_PAYMENT_GUARD, "");
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (allowLeave.current) return;
      event.preventDefault();
      event.returnValue = LEAVE_ORDER_MESSAGE;
    };
    const onClick = (event: MouseEvent) => {
      if (allowLeave.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      let next: URL;
      try {
        next = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (next.origin === window.location.origin && next.pathname === window.location.pathname) return;
      if (window.confirm(LEAVE_ORDER_MESSAGE)) {
        event.preventDefault();
        event.stopPropagation();
        allowLeave.current = true;
        const href = anchor.href;
        void persistDraft.current().then(() => window.location.assign(href)).catch(() => window.location.assign(href));
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    const onPop = () => {
      if (allowLeave.current) return;
      if (window.confirm(LEAVE_ORDER_MESSAGE)) {
        allowLeave.current = true;
        void persistDraft.current().then(() => history.back()).catch(() => history.back());
        return;
      }
      history.pushState(ORDER_PAYMENT_GUARD, "");
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [phase]);

  useEffect(() => {
    let cancelled = false;
    loadOrderDraft()
      .then((parsed) => {
        if (cancelled || !parsed) return;
        const stored = parsed.draft;
        setPaperSize(stored.paperSize);
        setCustomWidth(stored.customWidth);
        setCustomHeight(stored.customHeight);
        setInkColorCount(stored.inkColorCount);
        setSelectedColors(stored.selectedColors);
        setCopyQuantity(stored.copyQuantity);
        setFulfillmentMethod(stored.fulfillmentMethod);
        setEditedFulfillAddress(stored.fulfillAddress ? stored.fulfillAddress : null);
        setFulfillAtLocal(stored.fulfillAtLocal);
        setGuestName(stored.guestName);
        setGuestEmail(stored.guestEmail);
        setGuestPhone(stored.guestPhone);
        if (stored.orderId && stored.orderRecordKey) {
          setSavedOrder({ id: stored.orderId, recordKey: stored.orderRecordKey });
        }
        setArtworkFiles(filesFromDraft(stored.artwork));
        setPhase(stored.phase);
        setDraftNotice(parsed.artworkDropped
          ? "稿件未能保留，請再選一次。紙張、墨色、印量與交收已恢復。"
          : "已恢復上次選擇的規格、稿件與交收。");
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : "草稿已過期或無法恢復，請重新選擇規格與稿件。");
      })
      .finally(() => {
        if (!cancelled) setDraftHydrated(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!lockedOrderKey.current || lockedOrderKey.current === orderKey) return;
    lockedOrderKey.current = null;
    retainDraft.current = true;
  }, [orderKey]);

  useEffect(() => {
    if (!draftHydrated) return;
    const save = () => { void persistDraft.current().catch(() => undefined); };
    const timer = window.setTimeout(save, 200);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [draftHydrated, paperSize, customWidth, customHeight, inkColorCount, selectedColors, copyQuantity, artworkFiles, fulfillmentMethod, editedFulfillAddress, fulfillAtLocal, phase]);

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
  }, [showDetails, draftHydrated, phase]);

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
    if (!isCopyQuantity(quantity)) return;
    setCopyQuantity(quantity);
    maybeAdvance("quantity", isQuantitySectionComplete(quantity));
  }

  function chooseArtwork(id: InkColorId, file: File): string | null {
    const checked = validateUploadRequest(artworkInput(file));
    if (!checked.ok) return checked.error;
    const nextFiles = { ...artworkFiles, [id]: file };
    setArtworkFiles(nextFiles);
    setError(null);
    maybeAdvance("artwork", isArtworkSectionComplete(selectedColors, artworkByColorFromFiles(nextFiles)));
    return null;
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
    setSubmitting(true);
    setError(null);
    try {
      const session = await refreshBrowserSession();
      if (user && session === "signed-out") {
        throw new Error("登入已過期，請重新登入後再送出訂單。");
      }
      const orderId = await ensureOrder();
      if (!orderId) throw new Error("訂單資料已更改，請再按一次付款。");
      await syncFulfillment(orderId);
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, method: checkoutMethod }),
      });
      const checkout = (await checkoutResponse.json()) as {
        error?: string;
        url?: string | null;
        openUrl?: string | null;
        demo?: boolean;
      };
      if (!checkoutResponse.ok) throw new Error(checkout.error ?? "無法結帳。");
      retainDraft.current = false;
      await clearOrderDraft();
      const destination = checkoutDestination(checkout);
      allowLeave.current = true;
      if (destination) {
        window.location.assign(destination);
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

  function continueToAccount() {
    if (!specPage.ok) {
      setError(specPage.error);
      return;
    }
    setError(null);
    setPhase("account");
    scrollerRef.current?.scrollTo({ top: 0 });
  }

  function beginCheckout(checkoutMethod: CheckoutMethod) {
    if (loading) {
      setError("正在確認登入狀態，請再按一次。");
      return;
    }
    if (!user && !parseGuestContact({ name: guestName, email: guestEmail, phone: guestPhone }).ok) {
      setPhase("account");
      setError("請先登入、註冊，或填寫稱呼、電話和電郵。");
      scrollerRef.current?.scrollTo({ top: 0 });
      return;
    }
    const ready = canStartCheckout({ ...draft, checkoutMethod }, paymeReady);
    if (!ready.ok) {
      setPhase("account");
      setError(ready.error);
      scrollerRef.current?.scrollTo({ top: 0 });
      return;
    }
    void submit(checkoutMethod);
  }

  return (
    <main className="order-configurator lg:flex lg:h-full lg:min-h-0 lg:overflow-hidden">
      {!draftHydrated ? <p className="page-pad py-10 text-sm font-bold">正在讀取印單…</p> : null}
      <div
        ref={scrollerRef}
        hidden={!draftHydrated}
        className="order-config-scroller min-w-0 flex-1 lg:min-h-0 lg:overflow-y-auto lg:scroll-smooth lg:snap-y lg:snap-mandatory"
      >
        {phase === "account" ? (
          <section className="page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10">
            <button
              type="button"
              className="w-fit text-sm font-black underline underline-offset-4"
              onClick={() => setPhase("specs")}
            >
              返回修改規格
            </button>
            <p className="font-display mt-6 text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
            <h1 className="misregister-lg mt-3 text-5xl font-black leading-[0.9] md:text-6xl">印單</h1>
            <p className="mt-4 max-w-xl text-sm leading-7">這次選擇記在這裡。登入、註冊，或填寫稱呼、電話和電郵，再選交收和付款。</p>
            {draftNotice ? <p role="status" className="mt-4 max-w-xl text-sm font-bold">{draftNotice}</p> : null}
            <dl className="mt-8 grid max-w-xl gap-4 text-sm">
              <div className="grid gap-1 border-t border-foreground pt-3">
                <dt className="font-black">紙張</dt>
                <dd>{paperLabel}</dd>
              </div>
              <div className="grid gap-1 border-t border-foreground pt-3">
                <dt className="font-black">墨色</dt>
                <dd>{pickedColors.length === 0 ? "未選" : pickedColors.map((color) => color.name).join("、")}</dd>
              </div>
              <div className="grid gap-1 border-t border-foreground pt-3">
                <dt className="font-black">印量</dt>
                <dd>{copyQuantity} 張</dd>
              </div>
              <div className="grid gap-1 border-t border-foreground pt-3">
                <dt className="font-black">稿件</dt>
                <dd>{artworkSummary}</dd>
              </div>
              <div className="grid gap-1 border-t border-foreground pt-3">
                <dt className="font-black">交收</dt>
                <dd>{fulfillmentSummary}</dd>
              </div>
              {quote ? (
                <div className="grid gap-1 border-t border-foreground pt-3">
                  <dt className="font-black">合計</dt>
                  <dd className="text-2xl font-black">{formatHkd(quote.revenueCents)}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-8 grid max-w-xl gap-5">
              {user ? (
                <p className="text-sm leading-7">已登入 {user.displayName} · {user.email}</p>
              ) : (
                <>
                  <MemberAuthForm inline returnTo="/orders/new" beforeExternalAuth={persistDraftNow} />
                  <div className="grid gap-4 border-t border-foreground pt-5">
                    <h2 className="text-lg font-black">或以訪客完成</h2>
                    <p className="text-sm leading-7">填寫稱呼、電話和電郵。交收會在這之後出現。</p>
                    <label className="grid gap-2 text-sm font-black" htmlFor="guest-name">
                      稱呼
                      <Input id="guest-name" autoComplete="name" value={guestName} onChange={(event) => setGuestName(event.target.value)} />
                    </label>
                    <label className="grid gap-2 text-sm font-black" htmlFor="guest-phone">
                      電話
                      <Input id="guest-phone" type="tel" autoComplete="tel" value={guestPhone} onChange={(event) => setGuestPhone(event.target.value)} />
                    </label>
                    <label className="grid gap-2 text-sm font-black" htmlFor="guest-email">
                      電郵
                      <Input id="guest-email" type="email" autoComplete="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} />
                    </label>
                  </div>
                </>
              )}
            </div>
          </section>
        ) : null}
        {phase === "specs" ? (
        <>
        <section
          id="order-section-paper"
          data-order-section="paper"
          className="order-config-section page-pad flex min-h-[calc(100dvh-var(--site-header,0px))] flex-col justify-center py-10 lg:h-full lg:min-h-full lg:snap-start lg:snap-always"
        >
          <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
          <h1 className="misregister-lg mt-3 text-5xl font-black leading-[0.9] md:text-6xl">建立印單</h1>
          {draftNotice ? <p role="status" className="mt-4 max-w-xl text-sm font-bold">{draftNotice}</p> : null}
          <div className="mt-8 flex min-h-0 flex-1 flex-col">
            <SectionHeading title="紙張。選擇尺寸。" />
            <div className="grid min-h-0 flex-1 grid-cols-2 content-center items-stretch gap-5 sm:grid-cols-4">
              {PAPER_OPTIONS.map((item) => {
                const selected = paperSize === item.size;
                return (
                  <RisoDrop key={item.size} active={selected} contentClassName="h-full">
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => choosePaper(item.size)}
                      className={`flex h-full min-h-0 w-full flex-col items-center gap-3 border-2 bg-card px-1 pb-2 text-center ${selected ? "border-primary" : "border-foreground"}`}
                    >
                      <span
                        className="relative block aspect-[1600/1122] min-h-36 w-full sm:min-h-44"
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
                  </RisoDrop>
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
                <RisoDrop key={count} active={selected}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => changeInkCount(count)}
                    className={`min-h-14 w-full border-2 px-4 text-base font-black ${
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-foreground bg-card"
                    }`}
                  >
                    {count} 色
                  </button>
                </RisoDrop>
              );
            })}
          </div>
          <p className="mt-4 text-sm font-medium">
            已選 {selectedColors.length} 色，最多 {inkColorCount} 色。
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {INK_COLORS.map((color) => {
              const selected = selectedColors.includes(color.id);
              return (
                <RisoDrop key={color.id} active={selected}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${color.classic} ${color.name} ${color.hex}`}
                    onClick={() => toggleColor(color.id)}
                    className="relative aspect-square min-h-[7rem] w-full text-center text-lg font-black"
                    style={{ backgroundColor: color.hex, color: color.label }}
                  >
                    {selected ? (
                      <span className="absolute inset-2 border-2 border-white/90" aria-hidden />
                    ) : null}
                    <span className="relative">{color.name}</span>
                  </button>
                </RisoDrop>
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
                    className={`flex min-h-[11rem] w-full flex-col items-start border-2 p-5 text-left ${selected ? "border-primary bg-primary text-primary-foreground" : "border-foreground bg-card"}`}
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
              {artworkSlots.map((slot) => (
                <ArtworkDropZone
                  key={slot.id}
                  inkName={slot.name}
                  file={artworkFiles[slot.id]}
                  disabled={submitting}
                  onSelect={(file) => chooseArtwork(slot.id, file)}
                />
              ))}
              <p className="text-sm font-medium">每個專色一份 PDF 或 Adobe Illustrator（.ai），每份最多 20 MB。</p>
            </div>
          )}
        </section>

        </>
        ) : null}
      </div>

      <aside hidden={!draftHydrated} className="bg-secondary text-secondary-foreground lg:flex lg:h-full lg:w-[22rem] lg:shrink-0 lg:flex-col lg:overflow-y-auto">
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
            {phase === "specs" ? null : <SummaryRow label="交收" value={fulfillmentSummary} />}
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
          {prepareMessage ? <p className="text-sm font-bold">{prepareMessage}</p> : null}
          {error ? <p role="alert" className="text-sm font-bold">{error}</p> : null}
          {phase === "specs" ? (
            <>
              {!specPage.ok && !error ? <p className="text-sm font-bold">{specPage.error}</p> : null}
              <Button type="button" size="lg" className="w-full rounded-none" onClick={continueToAccount}>
                下一步：查看印單
              </Button>
            </>
          ) : (
            <>
              {!identityReady ? <p className="text-sm font-bold">請先登入、註冊，或填寫稱呼、電話和電郵。交收會在這之後出現。</p> : null}
              {identityReady ? <div className="grid gap-2">
                <p className="text-sm font-black">交收</p>
                {(["pickup", "meetup", "mail"] as const).map((method) => {
                  const selected = fulfillmentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseFulfillment(method)}
                      className={`min-h-12 w-full border-2 px-3 text-left text-sm font-black ${
                        selected ? "border-primary bg-primary text-primary-foreground" : "border-white bg-transparent"
                      }`}
                    >
                      {fulfillmentMethodLabel(method)}
                    </button>
                  );
                })}
                {fulfillmentMethod === "pickup" ? <p className="text-sm">{PICKUP_EXAMPLE_ADDRESS}</p> : null}
                {fulfillmentMethod === "mail" ? <p className="text-sm">郵寄不需選時間；寄出時間會自動定為下單後一星期。</p> : null}
                {fulfillmentNeedsAddress(fulfillmentMethod) ? (
                  <label className="grid gap-2 text-sm font-black" htmlFor="fulfill-address">
                    {fulfillmentMethod === "mail" ? "郵寄地址" : "面交地址"}
                    <Input
                      id="fulfill-address"
                      value={fulfillAddress}
                      onChange={(event) => setEditedFulfillAddress(event.target.value)}
                    />
                  </label>
                ) : null}
                {fulfillmentNeedsCustomerTime(fulfillmentMethod) ? (
                  <label className="grid gap-2 text-sm font-black" htmlFor="fulfill-at-pay">
                    交收時間
                    <Input
                      id="fulfill-at-pay"
                      type="datetime-local"
                      required
                      min={hongKongDateTimeLocalMin()}
                      value={fulfillAtLocal}
                      onChange={(event) => changeFulfillAt(event.target.value)}
                    />
                  </label>
                ) : null}
              </div> : null}
              <div className="grid gap-3">
                <p className="text-sm font-black">付款</p>
                {identityReady && !stripeReady.ok && !error ? <p className="text-sm font-bold">{stripeReady.error}</p> : null}
                <Button
                  type="button"
                  size="lg"
                  className="w-full rounded-none"
                  disabled={submitting}
                  onClick={() => beginCheckout("stripe")}
                >
                  {submitting ? "送出中…" : "Stripe 付款"}
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full rounded-none border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background"
                  disabled={submitting}
                  onClick={() => beginCheckout("payme")}
                >
                  {submitting ? "送出中…" : paymeReady ? "前往 PayMe" : "PayMe 待設定"}
                </Button>
              </div>
            </>
          )}
        </div>
      </aside>
    </main>
  );
}

function ArtworkDropZone({
  inkName,
  file,
  disabled,
  onSelect,
}: {
  inkName: string;
  file?: File;
  disabled: boolean;
  onSelect: (file: File) => string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function select(files: FileList) {
    if (disabled || files.length === 0) return;
    setError(files.length === 1 ? onSelect(files[0]) : "每個專色一次只能選一份稿件。");
  }

  return (
    <div className="grid gap-2">
      <RisoDrop active={dragging || Boolean(file)}>
        <button
          type="button"
          disabled={disabled}
          className={`flex min-h-24 w-full cursor-pointer items-center gap-4 border-2 px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground disabled:cursor-wait ${
            dragging ? "border-primary bg-primary/10" : "border-dashed border-foreground bg-card"
          }`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = disabled ? "none" : "copy";
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            select(event.dataTransfer.files);
          }}
        >
          <Upload className="pointer-events-none size-5 shrink-0" aria-hidden="true" />
          <span className="pointer-events-none grid min-w-0 gap-1">
            <span className="text-base font-black">稿件 · {inkName}</span>
            {file ? <span className="break-all text-sm font-bold">{file.name}</span> : null}
            <span className="text-sm">{file ? "點擊或拖放以更換稿件" : "點擊選檔，或將稿件拖到這裡"}</span>
          </span>
        </button>
      </RisoDrop>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.ai"
        hidden
        disabled={disabled}
        onChange={(event) => {
          if (event.currentTarget.files) select(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      {error ? <p role="alert" className="pt-1 text-sm font-bold text-destructive">{error}</p> : null}
    </div>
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
