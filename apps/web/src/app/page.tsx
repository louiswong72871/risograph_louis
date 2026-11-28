import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import { MIN_COPIES, SETUP_FEE_CENTS } from "@/lib/pricing";
import { formatTwd } from "@/lib/money";

const STEPS = [
  { title: "選規格", body: "紙張尺寸、墨色數、印量。價格由伺服器計算，畫面不能自己改售價。" },
  { title: "上傳稿件", body: "PDF、PNG 或 JPG。正式環境會拿到短時效的 R2 上傳網址，桶子保持私人。" },
  { title: "付款與追蹤", body: "Stripe 測試模式結帳。印製狀態是待印、印製中、完成。" },
];

export default function HomePage() {
  return (
    <main>
      <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 md:grid-cols-[1.2fr_0.8fr] md:py-20">
        <div>
          <p className="text-xs font-bold tracking-[0.28em] text-secondary">孔版印刷 · RISOGRAPH</p>
          <h1 className="mt-3 text-5xl font-black leading-none md:text-6xl">{STUDIO_NAME}</h1>
          <p className="mt-4 max-w-xl text-lg leading-8">{STUDIO_TAGLINE}。把專色印在紙上，不把流程做成黑盒子。</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/orders/new">建立印單</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/login">登入或進入示範</Link>
            </Button>
          </div>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>這一版在做什麼</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-6">
            <p>顧客：登入、選孔版規格、上傳檔案、用 Stripe Hosted Checkout 付款、看自己的訂單。</p>
            <p>店務：看顧客與全部訂單、下載授權連結、改印製狀態，並記錄每張單的營收與墨水／紙張成本，算出毛利。</p>
            <p>
              開版費 {formatTwd(SETUP_FEE_CENTS)}，印量 {MIN_COPIES} 張起。還沒接上外部帳號時，會停在示範／待設定模式。
            </p>
          </CardContent>
        </Card>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-16 md:grid-cols-3">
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
    </main>
  );
}
