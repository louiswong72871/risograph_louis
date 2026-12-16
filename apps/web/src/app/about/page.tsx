import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { STUDIO_AREA, STUDIO_EMAIL, STUDIO_HOURS } from "@/lib/brand";
import { COPY_QUANTITIES } from "@/lib/order-steps";
import { readPublishedSiteCopy } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "關於孔版印務社",
  description: "了解孔版印務社的小量專色印刷、印件示例、交稿方式及交收安排。",
};

const SECTIONS = [
  { id: "concept", label: "工作室理念" },
  { id: "print-examples", label: "印件示例" },
  { id: "print-process", label: "下單與交稿" },
  { id: "studio-info", label: "工作室資訊" },
] as const;

const EXAMPLES = [
  {
    title: "小誌內頁",
    specs: "A5 · 黑墨 · 50 張",
    idea: "用單色印插畫或文字，以網點做出深淺。",
    image: "/studio/prints-table.webp",
    alt: "桌上的小誌與印件",
  },
  {
    title: "雙色海報",
    specs: "A3 · 藍＋螢光粉 · 10 張",
    idea: "把兩種墨色分成獨立稿件，利用交疊區域增加色階。",
    image: "/studio/print-tram.webp",
    alt: "城市電車海報",
  },
  {
    title: "插畫小卡",
    specs: "A6 · 亮紅＋黃 · 100 張",
    idea: "用少量色塊突出主圖，並在文字和裁切邊緣之間留白。",
    image: "/studio/print-flowers.webp",
    alt: "花卉印件",
  },
] as const;

const CONTACT: { label: string; value: string | null; email?: boolean }[] = [
  { label: "電郵", value: STUDIO_EMAIL, email: true },
  { label: "地區", value: STUDIO_AREA },
  { label: "開放時間", value: STUDIO_HOURS },
];

export default async function AboutPage() {
  const copy = await readPublishedSiteCopy();
  const contact = CONTACT.filter((item) => item.value);

  return (
    <main className="page-wrap pb-16">
      <header className="grid gap-6 border-b-2 border-foreground py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-center md:gap-12 md:py-14">
        <div className="grid content-center gap-5">
          <h1 className="text-4xl font-black leading-tight md:text-6xl">關於{copy.studio_name}</h1>
          <p className="text-lg font-bold">{copy.studio_tagline}</p>
          <p className="max-w-md leading-8">印海報、小誌內頁或插畫卡，從 10 張開始。選好紙張和墨色，就能試算整張印單的金額。</p>
          <Button asChild className="w-fit">
            <Link href="/orders/new">選規格與看價格</Link>
          </Button>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden bg-card">
          <Image
            src="/studio/studio-workshop.webp"
            alt="孔版印刷工作室"
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      </header>

      <nav aria-label="工作室介紹目錄" className="flex flex-wrap gap-x-6 gap-y-1 border-b border-foreground/25 py-2 text-sm font-bold">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
            {section.label}
          </a>
        ))}
      </nav>

      <section id="concept" className="scroll-mt-28 grid gap-5 border-b border-foreground/25 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10 md:py-14">
        <h2 className="text-3xl font-black">工作室理念</h2>
        <div className="grid max-w-2xl gap-4 leading-8">
          <p>從紙張和一兩種墨色開始，先印一小批，讓墨色交疊、紙面紋理和細微錯位成為作品的一部分。</p>
          <p>每種專色各印一次。可以用單色保留線條，也可以讓不同顏色互相重疊。作品需要精確對位時，請先看看孔版印刷的特性。</p>
          <Link href="/risograph" className="w-fit font-bold underline underline-offset-4">認識孔版印刷與素材</Link>
        </div>
      </section>

      <section id="print-examples" className="scroll-mt-28 grid gap-6 border-b border-foreground/25 py-10 md:py-14">
        <div className="grid gap-2">
          <h2 className="text-3xl font-black">印件示例</h2>
          <p className="leading-7">以下是可用來試算的示例配搭。圖片供構圖參考，墨色以實物為準。</p>
        </div>
        <ul className="grid gap-8 md:grid-cols-3">
          {EXAMPLES.map((example) => (
            <li key={example.title} className="grid content-start gap-3">
              <div className="relative aspect-[4/3] overflow-hidden border border-foreground/20 bg-card">
                <Image src={example.image} alt={example.alt} fill sizes="(min-width: 768px) 32vw, 100vw" className="object-cover" />
              </div>
              <h3 className="text-xl font-black">{example.title}</h3>
              <p className="text-sm font-bold">{example.specs}</p>
              <p className="text-sm leading-6">{example.idea}</p>
            </li>
          ))}
        </ul>
      </section>

      <section id="print-process" className="scroll-mt-28 grid gap-5 border-b border-foreground/25 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10 md:py-14">
        <h2 className="text-3xl font-black">下單與交稿</h2>
        <ol className="list-decimal space-y-4 pl-5 leading-7 marker:font-black">
          <li><strong>選規格與試算。</strong> 選 A3、A4、A5、A6 或自訂尺寸、1 至 3 種墨色，以及 {COPY_QUANTITIES.join("、")} 張。價格會隨規格更新。</li>
          <li><strong>準備分色檔。</strong> 每種墨色各交一個 PDF 或 AI，每份最多 20 MB。各色檔案用相同頁面尺寸和對齊位置，可用檔名標示墨色。</li>
          <li><strong>確認交收。</strong> 在下單頁選到店自取、面交或郵寄，再核對稿件、交收資料與金額。</li>
        </ol>
      </section>

      <section id="studio-info" className="scroll-mt-28 grid gap-5 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-10 md:py-14">
        <h2 className="text-3xl font-black">工作室資訊</h2>
        <div className="grid gap-5 leading-7">
          <p>到店自取或面交可在下單頁選時間，最早為下單後 5 個工作天。選郵寄時，系統以一星期後作為預計寄出時間。</p>
          {contact.length > 0 ? (
            <dl className="grid gap-3">
              {contact.map(({ label, value, email }) => (
                <div key={label} className="grid gap-1 border-t border-foreground/25 pt-3 sm:grid-cols-[7rem_1fr]">
                  <dt className="font-bold">{label}</dt>
                  <dd>{email ? <a href={`mailto:${value}`} className="underline">{value}</a> : value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm">工作室地址及開放時間尚待公布。</p>
          )}
        </div>
      </section>
    </main>
  );
}
