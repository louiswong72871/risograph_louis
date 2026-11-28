import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import {
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  MAX_COPIES,
  MIN_COPIES,
  PAPER_PRICE_PER_COPY_CENTS,
  SETUP_FEE_CENTS,
} from "@/lib/pricing";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";
import type { PaperSize } from "@/lib/types";

const PAPER_ORDER: PaperSize[] = ["A4", "A3", "B5", "B4"];
const MAX_UPLOAD_MB = MAX_UPLOAD_BYTES / (1024 * 1024);

export default function GuidePage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-8 px-6 py-12">
      <div className="grid gap-3">
        <h1 className="text-5xl font-black">印刷說明</h1>
        <p className="max-w-xl leading-relaxed">下單前先看規格、檔案怎麼交，以及孔版會有的不完美。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>規格與價格</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm leading-relaxed">
          <p>售價由伺服器計算。下單時不能改價。應付是開版費，加上紙張，再加上墨色。</p>
          <dl className="grid gap-3">
            <div className="grid gap-1 border-t-2 border-foreground pt-3">
              <dt className="text-xs font-black tracking-[0.16em]">開版費</dt>
              <dd>
                {formatTwd(SETUP_FEE_CENTS)}，每張印單一次。
              </dd>
            </div>
            <div className="grid gap-1 border-t-2 border-foreground pt-3">
              <dt className="text-xs font-black tracking-[0.16em]">紙張</dt>
              <dd className="grid gap-2">
                {PAPER_ORDER.map((size) => (
                  <span key={size} className="flex justify-between gap-4">
                    <span>{paperSizeLabel(size)}</span>
                    <span>每張 {formatTwd(PAPER_PRICE_PER_COPY_CENTS[size])}</span>
                  </span>
                ))}
              </dd>
            </div>
            <div className="grid gap-1 border-t-2 border-foreground pt-3">
              <dt className="text-xs font-black tracking-[0.16em]">墨色</dt>
              <dd>
                1、2 或 3 色，專色疊印。每色每張 {formatTwd(INK_PRICE_PER_COLOR_PER_COPY_CENTS)}。色塊在下單頁選擇，例如螢光粉、藍、黃。
              </dd>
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
      <Card>
        <CardHeader>
          <CardTitle>檔案</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed">
            <li>接受 PDF、PNG 或 JPG，最大 {MAX_UPLOAD_MB} MB。</li>
            <li>稿件尺寸請對應所選紙張。內容不要貼齊裁切邊，留出安全範圍。</li>
            <li>下單頁一次只上傳一個檔。多色時請盡量每色一個檔，或另附一張完成效果；這次還不能在下單頁分色上傳。</li>
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>孔版的手感</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid list-disc gap-2 pl-5 text-sm leading-relaxed">
            <li>孔版是專色疊印。螢幕上的顏色不會和實物完全一樣。</li>
            <li>可能有輕微套印偏差、墨點，或濃淡不均。這是孔版特性，不是瑕疵保證。</li>
          </ul>
        </CardContent>
      </Card>
      <Button asChild className="w-fit">
        <Link href="/orders/new">前往下單</Link>
      </Button>
    </main>
  );
}
