"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import type { CheckoutMethod } from "@/lib/payme";
import { MAX_COPIES, MIN_COPIES } from "@/lib/pricing";
import type { PaperSize } from "@/lib/types";

type QuoteResponse = {
  quote?: { revenueCents: number; setupFeeCents: number; paperChargeCents: number; inkChargeCents: number };
  error?: string;
};

const PAPERS: PaperSize[] = ["A4", "A3", "B5", "B4"];

export default function NewOrderPage() {
  const { user, loading, config } = useStudio();
  const router = useRouter();
  const [method, setMethod] = useState<CheckoutMethod>("stripe");
  const [paperSize, setPaperSize] = useState<PaperSize>("A4");
  const [inkColorCount, setInkColorCount] = useState(1);
  const [copyQuantity, setCopyQuantity] = useState(50);
  const [file, setFile] = useState<File | null>(null);
  const [quote, setQuote] = useState<QuoteResponse["quote"] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    const handle = setTimeout(() => {
      void fetch("/api/pricing/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperSize, inkColorCount, copyQuantity }),
      })
        .then(async (response) => {
          const body = (await response.json()) as QuoteResponse;
          if (!response.ok || !body.quote) {
            setQuote(null);
            setQuoteError(body.error ?? "無法計價。");
            return;
          }
          setQuoteError(null);
          setQuote(body.quote);
        })
        .catch(() => setQuoteError("無法計價。"));
    }, 200);
    return () => clearTimeout(handle);
  }, [user, paperSize, inkColorCount, copyQuantity]);

  const paymeReady = Boolean(config?.integrations.payme);

  async function submit() {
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
      const checkoutResponse = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: created.order.id, method }),
      });
      const checkout = (await checkoutResponse.json()) as { error?: string; url?: string | null; demo?: boolean };
      if (!checkoutResponse.ok) throw new Error(checkout.error ?? "無法結帳。");
      if (checkout.url) {
        window.location.href = checkout.url;
        return;
      }
      router.push(`/orders/${created.order.id}?checkout=${checkout.demo ? "demo" : "success"}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "送出失敗。");
    } finally {
      setSubmitting(false);
    }
  }

  if (!loading && !user) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <Card>
          <CardContent className="pt-5">
            <p>下單前請先登入。</p>
            <Button asChild className="mt-4">
              <Link href="/login">前往登入</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <div>
        <h1 className="text-3xl font-black">建立孔版印單</h1>
        <p className="mt-2 text-sm text-muted-foreground">售價由伺服器依紙張、墨色與印量計算。客戶端不能改價。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>付款方式</CardTitle>
        </CardHeader>
        <CardContent>
          <fieldset className="grid gap-2">
            <legend className="sr-only">付款方式</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="payment-method"
                value="stripe"
                checked={method === "stripe"}
                onChange={() => setMethod("stripe")}
              />
              Stripe
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="payment-method"
                value="payme"
                checked={method === "payme"}
                disabled={!paymeReady}
                onChange={() => setMethod("payme")}
              />
              {paymeReady ? "PayMe" : "PayMe（待設定）"}
            </label>
            {method === "payme" && paymeReady ? (
              <p className="text-sm leading-6 text-muted-foreground">
                選好後填寫下面的印單。應付金額由伺服器計算並記在訂單上。個人 PayMe
                收款連結不能自動確認入帳，PayMe 頁面可能要再輸入一次金額。送出後訂單維持「PayMe
                待確認」，工作室核對到帳後才會標成已付款。
              </p>
            ) : null}
            {!paymeReady ? (
              <p className="text-sm leading-6 text-muted-foreground">
                PayMe 待設定。留空就不會前往付款，也不會把訂單標成已付款。
              </p>
            ) : null}
          </fieldset>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>印刷規格</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <label className="grid gap-1">
            <Label>紙張尺寸</Label>
            <select
              className="h-10 rounded-md border-2 border-foreground bg-card px-3"
              value={paperSize}
              onChange={(event) => setPaperSize(parsePaper(event.target.value))}
            >
              {PAPERS.map((size) => (
                <option key={size} value={size}>
                  {paperSizeLabel(size)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <Label>墨色數（專色疊印，例如螢光粉、藍、黃）</Label>
            <select
              className="h-10 rounded-md border-2 border-foreground bg-card px-3"
              value={inkColorCount}
              onChange={(event) => setInkColorCount(Number(event.target.value))}
            >
              <option value={1}>單色</option>
              <option value={2}>雙色</option>
              <option value={3}>三色</option>
            </select>
          </label>
          <label className="grid gap-1">
            <Label>
              印量（{MIN_COPIES}–{MAX_COPIES}）
            </Label>
            <Input
              type="number"
              min={MIN_COPIES}
              max={MAX_COPIES}
              value={copyQuantity}
              onChange={(event) => setCopyQuantity(Number(event.target.value))}
            />
          </label>
          <label className="grid gap-1">
            <Label>稿件（PDF / PNG / JPG，最大 20 MB）</Label>
            <Input
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <div className="rounded-md border-2 border-dashed border-foreground p-4">
            {quoteError ? <p className="text-sm text-destructive">{quoteError}</p> : null}
            {quote ? (
              <div className="text-sm leading-7">
                <p>開版費 {formatTwd(quote.setupFeeCents)}</p>
                <p>紙張 {formatTwd(quote.paperChargeCents)} · 墨色 {formatTwd(quote.inkChargeCents)}</p>
                <p className="text-lg font-black">應付 {formatTwd(quote.revenueCents)}</p>
              </div>
            ) : (
              <p className="text-sm">正在向伺服器詢價…</p>
            )}
          </div>
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
          <Button
            disabled={submitting || !user || (method === "payme" && !paymeReady)}
            onClick={() => void submit()}
          >
            {submitLabel(submitting, method, paymeReady)}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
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

function parsePaper(value: string): PaperSize {
  switch (value) {
    case "A3":
    case "A4":
    case "B4":
    case "B5":
      return value;
    default:
      return "A4";
  }
}
