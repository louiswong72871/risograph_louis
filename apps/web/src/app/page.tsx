import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import { formatTwd } from "@/lib/money";
import { MAX_COPIES, MIN_COPIES, SETUP_FEE_CENTS } from "@/lib/pricing";

export const metadata: Metadata = {
  title: STUDIO_NAME,
  description: `${STUDIO_NAME}：${STUDIO_TAGLINE}。小量專色孔版印刷，可在線上建立印單。`,
};

const STEPS = [
  {
    title: "選紙與專色",
    body: "四種紙張、一到三個專色。印量有下限與上限，開版費每一張訂單收一次。",
  },
  {
    title: "交一份稿",
    body: "一張訂單上傳一個 PDF、PNG 或 JPG。雙色、三色也放在同一份檔案裡。",
  },
  {
    title: "建立印單",
    body: "登入後選規格、上傳稿件。印製狀態可在我的訂單查看：待印、印製中、完成。",
  },
];

export default function HomePage() {
  return (
    <main>
      <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 md:grid-cols-[1.2fr_0.8fr] md:py-20">
        <div>
          <p className="text-xs font-bold tracking-[0.28em] text-secondary">孔版印刷 · RISOGRAPH</p>
          <h1 className="mt-3 text-5xl font-black leading-none md:text-6xl">{STUDIO_NAME}</h1>
          <p className="mt-4 max-w-xl text-lg leading-8">
            {STUDIO_TAGLINE}。專色一色一色印在紙上，做少量的孔版印刷。
          </p>
          <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
            孔版不是四色網點。每一個顏色是一塊版、一層實色，所以顏色比較實，也會有套色時常見的輕微偏差。紙張、墨色數、印量與交稿方式寫在印刷說明。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/orders/new">建立印單</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/guide">印刷說明</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/about">關於／聯絡</Link>
            </Button>
          </div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>現在可以印的範圍</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p>
              開版費 {formatTwd(SETUP_FEE_CENTS)}，每一張訂單收一次。印量 {MIN_COPIES} 到 {MAX_COPIES} 張。
            </p>
            <p>墨色選單色、雙色或三色。紙張是 A4、A3、B5、B4。下單頁會依價目算出應付金額。</p>
            <p>
              <Link
                href="/guide"
                className="font-bold text-secondary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                看完整印刷說明
              </Link>
            </p>
          </CardContent>
        </Card>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-10 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <Card key={step.title}>
            <CardHeader>
              <p className="text-xs font-bold text-primary">0{index + 1}</p>
              <CardTitle>{step.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-6 text-muted-foreground">{step.body}</CardContent>
          </Card>
        ))}
      </section>
      <p className="mx-auto max-w-5xl px-4 pb-16 text-xs leading-6 text-muted-foreground">
        若頁面上方出現「示範／待設定模式」，表示收款或檔案上傳還沒接上。可以走一遍下單，訂單不會真的收款或上傳檔案。
      </p>
    </main>
  );
}
