import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import {
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  MAX_COPIES,
  MIN_COPIES,
  PAPER_PRICE_PER_COPY_CENTS,
  SETUP_FEE_CENTS,
  isInkColorCount,
  quoteOrder,
} from "@/lib/pricing";
import type { InkColorCount, PaperSize } from "@/lib/types";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";

export const metadata: Metadata = {
  title: `印刷說明 · ${STUDIO_NAME}`,
  description: `${STUDIO_NAME}的紙張尺寸、專色數、印量、開版費與交稿方式。金額為新台幣。`,
};

/** Dropdown order on /orders/new. Every PaperSize has to appear here. */
const PAPER_RANK = {
  A4: 0,
  A3: 1,
  B5: 2,
  B4: 3,
} as const satisfies Record<PaperSize, number>;

const PAPER_OPTIONS = (Object.keys(PAPER_RANK) as PaperSize[]).sort(
  (left, right) => PAPER_RANK[left] - PAPER_RANK[right],
);

/** Labels match the ink dropdown on /orders/new. */
const INK_LABEL = {
  1: "單色",
  2: "雙色",
  3: "三色",
} as const satisfies Record<InkColorCount, string>;

const INK_OPTIONS = (Object.keys(INK_LABEL) as `${InkColorCount}`[])
  .map((key) => Number(key))
  .filter(isInkColorCount)
  .sort((left, right) => left - right)
  .map((count) => ({ count, label: INK_LABEL[count] }));

const EXAMPLE = quoteOrder({
  paperSize: "A4",
  inkColorCount: 1,
  copyQuantity: MIN_COPIES,
});

const maxUploadMb = MAX_UPLOAD_BYTES / (1024 * 1024);
const MAX_UPLOAD_LABEL = Number.isInteger(maxUploadMb) ? `${maxUploadMb} MB` : `${maxUploadMb.toFixed(1)} MB`;

export default function GuidePage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <div>
        <p className="text-xs font-bold tracking-[0.22em] text-secondary">{STUDIO_EN}</p>
        <h1 className="mt-2 text-3xl font-black">印刷說明</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          下面是現在下單頁實際接受的規格與價目，金額是新台幣。送出前，下單頁會依這些數字算出應付金額。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>紙張尺寸</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="pb-3 text-left leading-6">
                下單時可以選這四種。括號裡是成品尺寸，紙價是每一張的價錢。
              </caption>
              <thead>
                <tr className="border-b-2 border-foreground">
                  <th scope="col" className="py-2 font-black">
                    尺寸
                  </th>
                  <th scope="col" className="py-2 text-right font-black">
                    每張紙價
                  </th>
                </tr>
              </thead>
              <tbody>
                {PAPER_OPTIONS.map((size) => (
                  <tr key={size} className="border-b-2 border-foreground">
                    <th scope="row" className="py-2 font-bold">
                      {paperSizeLabel(size)}
                    </th>
                    <td className="py-2 text-right">{formatTwd(PAPER_PRICE_PER_COPY_CENTS[size])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>墨色</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm leading-7">
          <p>
            孔版用專色，一色一塊版。下單時選的是墨色數，不是某一罐墨的名稱。可以選的是{INK_OPTIONS.map((option) => option.label).join("、")}。每一色、每一張加 {formatTwd(INK_PRICE_PER_COLOR_PER_COPY_CENTS)}。雙色是這個單價的兩倍，三色是三倍。
          </p>
          <p>
            下單頁寫著「專色疊印，例如螢光粉、藍、黃」。那句話是在說明專色疊印，不是一份可以點選的色票，也沒有欄位指定墨水名稱。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>印量與開版費</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm leading-7">
          <p>
            印量要是整數，最少 {MIN_COPIES} 張，最多 {MAX_COPIES} 張。每一張訂單加一次開版費 {formatTwd(SETUP_FEE_CENTS)}。開版費不乘墨色數，也不乘張數。
          </p>
          <p>應付 = 開版費 + 張數 × 該尺寸紙價 + 張數 × 墨色數 × 每色單價。</p>
          <p>
            例如 A4、單色、{MIN_COPIES} 張：開版費 {formatTwd(EXAMPLE.setupFeeCents)}，紙張 {formatTwd(EXAMPLE.paperChargeCents)}，墨色 {formatTwd(EXAMPLE.inkChargeCents)}，合計 {formatTwd(EXAMPLE.revenueCents)}。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>怎麼交稿</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm leading-7">
          <p>
            一張訂單上傳一個檔案，格式是 PDF、PNG 或 JPG（副檔名 pdf、png、jpg 或 jpeg），最大 {MAX_UPLOAD_LABEL}。雙色、三色也是同一個檔案，不要拆成一色一個檔。
          </p>
          <p>
            請交扁平的成品。PDF 把圖層合併，字體嵌入或轉成外框；PNG 與 JPG 本身就是單層影像。AI、PSD 和其他還能分層編輯的原始檔不會被收下。
          </p>
          <p>
            這不是四色印刷。檔案裡的彩色照片不會被自動分成專色，系統只依你選的墨色數計價。請在四周留白，不要把文字或重要圖樣貼齊紙邊。價目沒有另外規定留白要留幾毫米。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>套位與小瑕疵</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm leading-7">
          <p>
            兩色以上疊印時，顏色之間可能有輕微套位偏差。墨色也可能深淺不均，或留下小髒點、紙紋。成品不會每一張都跟螢幕上的檔案完全一樣。這些是孔版印刷常見的情況。
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3 pb-6">
        <Button asChild>
          <Link href="/orders/new">建立印單</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/about">關於／聯絡</Link>
        </Button>
      </div>
    </main>
  );
}
