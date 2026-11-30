import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_EN } from "@/lib/brand";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import { readPublishedSiteCopy } from "@/lib/site-content";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  CUSTOM_MAX_LONG_SIDE_MM,
  CUSTOM_MAX_SHORT_SIDE_MM,
  CUSTOM_MIN_SIDE_MM,
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  MAX_COPIES,
  MIN_COPIES,
  PAPER_PRICE_PER_COPY_CENTS,
  SETUP_FEE_CENTS,
} from "@/lib/pricing";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";

const PAPER_ORDER = ["A3", "A4", "A5", "A6"] as const;
const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1024 * 1024);
const CARD_BARS = ["bg-primary", "bg-secondary", "bg-accent", "bg-spot-teal"] as const;

export default async function GuidePage() {
  const copy = await readPublishedSiteCopy();
  return (
    <main>
      <div className="page-wrap grid gap-10 py-12 md:py-16">
        <div className="grid gap-4">
          <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
          <h1 className="misregister-lg max-w-5xl text-6xl font-black leading-[0.9] md:text-8xl">印刷說明</h1>
          <p className="max-w-xl text-lg leading-relaxed whitespace-pre-wrap">{copy.services_body}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="overflow-hidden">
            <div className={`h-2 ${CARD_BARS[0]}`} />
            <CardHeader>
              <p className="font-display text-3xl text-primary">01</p>
              <CardTitle className="text-2xl">規格與價格</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm leading-relaxed">
              <p>售價由伺服器計算。下單時不能改價。應付是開版費，加上紙張，再加上墨色。</p>
              <dl className="grid gap-3">
                <div className="grid gap-1 border-t-2 border-foreground pt-3">
                  <dt className="text-xs font-black tracking-[0.16em]">開版費</dt>
                  <dd>{formatHkd(SETUP_FEE_CENTS)}，每張印單一次。</dd>
                </div>
                <div className="grid gap-1 border-t-2 border-foreground pt-3">
                  <dt className="text-xs font-black tracking-[0.16em]">印量</dt>
                  <dd>
                    計價接受 {MIN_COPIES} 至 {MAX_COPIES} 張。下單頁目前可選 10、50、100 張。
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            <div className={`h-2 ${CARD_BARS[1]}`} />
            <CardHeader>
              <p className="font-display text-3xl text-primary">02</p>
              <CardTitle className="text-2xl">紙張與墨色</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm leading-relaxed">
              <dl className="grid gap-3">
                <div className="grid gap-1">
                  <dt className="text-xs font-black tracking-[0.16em]">紙張</dt>
                  <dd className="grid gap-2">
                    {PAPER_ORDER.map((size) => (
                      <span key={size} className="flex justify-between gap-4">
                        <span>{paperSizeLabel(size)}</span>
                        <span>每張 {formatHkd(PAPER_PRICE_PER_COPY_CENTS[size])}</span>
                      </span>
                    ))}
                    <span>
                      自訂尺寸依面積相對 A4（{A4_WIDTH_MM} × {A4_HEIGHT_MM} mm）計價。每張為{" "}
                      {formatHkd(PAPER_PRICE_PER_COPY_CENTS.A4)} ×（寬 × 高）／（{A4_WIDTH_MM} × {A4_HEIGHT_MM}
                      ），四捨五入成整數分，且不低於 {formatHkd(PAPER_PRICE_PER_COPY_CENTS.A6)}。每邊至少{" "}
                      {CUSTOM_MIN_SIDE_MM} mm，短邊最多 {CUSTOM_MAX_SHORT_SIDE_MM} mm，長邊最多 {CUSTOM_MAX_LONG_SIDE_MM}{" "}
                      mm。
                    </span>
                  </dd>
                </div>
                <div className="grid gap-1 border-t-2 border-foreground pt-3">
                  <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
                  <dd>
                    1、2 或 3 色，專色疊印。每色每張 {formatHkd(INK_PRICE_PER_COLOR_PER_COPY_CENTS)}。色塊在下單頁選擇，例如螢光粉、藍、黃。
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            <div className={`h-2 ${CARD_BARS[2]}`} />
            <CardHeader>
              <p className="font-display text-3xl text-primary">03</p>
              <CardTitle className="text-2xl">檔案</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed">
                <li>接受 PDF、PNG 或 JPG，最大 {MAX_UPLOAD_MB} MB。</li>
                <li>稿件尺寸請對應所選紙張。內容不要貼齊裁切邊，留出安全範圍。</li>
                <li>下單頁一次只上傳一個檔。多色時請盡量每色一個檔，或另附一張完成效果；這次還不能在下單頁分色上傳。</li>
              </ul>
            </CardContent>
          </Card>
          <Card className="overflow-hidden">
            <div className={`h-2 ${CARD_BARS[3]}`} />
            <CardHeader>
              <p className="font-display text-3xl text-primary">04</p>
              <CardTitle className="text-2xl">孔版的手感</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed">
                <li>孔版是專色疊印。螢幕上的顏色不會和實物完全一樣。</li>
                <li>可能有輕微套印偏差、墨點，或濃淡不均。這是孔版特性，不是瑕疵保證。</li>
              </ul>
            </CardContent>
          </Card>
        </div>
        <Button asChild className="w-fit">
          <Link href="/orders/new">前往下單</Link>
        </Button>
      </div>
      <PngFrame bare alt="成品與小誌" src="/studio/prints-table.webp" className="h-[52vh] min-h-72 w-full" />
    </main>
  );
}
