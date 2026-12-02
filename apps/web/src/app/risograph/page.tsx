import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "什麼是孔版",
  description: "孔版印刷和數碼印刷不一樣。了解模版、專色、套印偏差，以及下單時需要準備的檔案。",
};

const INK_FRAMES = [
  { src: "/studio/ink-bottles.webp", alt: "洋紅、青、黃墨水" },
  { src: "/studio/drum-separation.webp", alt: "色鼓與分色" },
] as const;

const WIDE_PRINTS = [
  { src: "/studio/print-surf.webp", alt: "粉紅太陽下的衝浪" },
  { src: "/studio/print-palm-moon.webp", alt: "月亮與棕櫚" },
  { src: "/studio/print-palm-night.webp", alt: "夜晚的棕櫚與月亮" },
  { src: "/studio/print-beach.webp", alt: "陽光下的沙灘" },
] as const;

const FINISHED_PRINTS = [
  { src: "/studio/print-cat.webp", alt: "窗台上的貓" },
  { src: "/studio/print-flowers.webp", alt: "綠橙紫花卉" },
  { src: "/studio/print-tram.webp", alt: "雨中的香港電車" },
  { src: "/studio/print-party.webp", alt: "派對人潮" },
] as const;

function Section({ en, zh, children }: { en: string; zh: string; children: ReactNode }) {
  return (
    <section className="mt-32 md:mt-36">
      <h2 className="font-display text-5xl uppercase leading-none tracking-[0.04em] md:text-6xl">{en}</h2>
      <h3 className="mt-8 text-2xl font-black">{zh}</h3>
      <div className="mt-6 max-w-[42rem] space-y-6 text-base leading-[1.85]">{children}</div>
    </section>
  );
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-16 md:mt-20">
      <h3 className="font-display text-3xl uppercase leading-none tracking-[0.06em]">{title}</h3>
      <div className="mt-6 max-w-[42rem] space-y-6 text-base leading-[1.85]">{children}</div>
    </section>
  );
}

export default function RisographIntroPage() {
  return (
    <main>
      <article className="riso-intro mx-auto w-full max-w-[980px] px-[clamp(1.75rem,8vw,5.5rem)] pb-16 pt-20 md:pb-20 md:pt-28">
        <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
        <h1 className="misregister-lg mt-6 max-w-4xl text-6xl font-black leading-[0.9] md:text-8xl">什麼是孔版</h1>
        <p className="mt-12 max-w-[42rem] text-lg leading-relaxed">
          孔版印刷和數碼印刷不一樣。下單前，先了解它的特性和限制，再決定作品是否適合用這種方法印。
        </p>
        <p className="mt-4 max-w-[42rem] text-sm leading-relaxed">
          This is not digital printing. The notes below explain how risograph behaves, so you can decide if it suits the
          work.
        </p>

        <Section en="Stencil" zh="模版">
          <p>
            Risograph 是孔版印刷的一種。每種專色會先做成一張模版，油墨再從模版的空隙印到紙上。多一色，就多一張模版、多一次過機，費用也會隨之增加。我們一張單最多三色。
          </p>
        </Section>

        <Section en="Mis-registration" zh="套印偏差">
          <p>
            孔版幾乎一定會有輕微錯位。同一檔印出來的每一張，都不會完全一樣。多色作品要重複過機，錯位通常更明顯。如果作品必須精確對位，要先衡量是否適合用孔版。
          </p>
        </Section>

        <Section en="Ink" zh="油墨">
          <p>
            孔版用專色油墨，不是螢幕上的四色混合。大面積色塊有時會不夠均勻，也可能比較容易擦到。螢幕上看到的顏色，不能當作實物保證。
          </p>
        </Section>

        <Section en="Level" zh="濃淡">
          <p>深淺是用網點疏密來表現：越深，網點越密。不是數碼印刷那種連續色調。</p>
        </Section>
      </article>

      <section className="grid w-full gap-2 py-2 md:grid-cols-2">
        {INK_FRAMES.map((frame) => (
          <PngFrame key={frame.src} bare alt={frame.alt} src={frame.src} className="aspect-[4/3] w-full" />
        ))}
      </section>

      <article className="riso-intro mx-auto w-full max-w-[980px] px-[clamp(1.75rem,8vw,5.5rem)] py-8 md:py-12">
        <Section en="Coloring" zh="疊色">
          <p>
            油墨通常比較透，兩色重疊會混出另一種顏色。這可以當成設計手法。如果不要混色，就要在重疊的位置留空；留空後若有輕微錯位，中間可能露出紙白。
          </p>
        </Section>

        <Topic title="Preview">
          <p>
            在分色稿裡把各色圖層設成疊加（multiply），可以大概預覽混色後的效果。預覽只能當參考：實物會因紙張和印刷條件而有差異，也不能在螢幕上準確對色。
          </p>
        </Topic>
      </article>

      <PngFrame
        bare
        alt="孔版印刷機"
        src="/studio/riso-machine.webp"
        className="h-[min(70vh,40rem)] min-h-72 w-full"
      />

      <section className="grid w-full md:grid-cols-2">
        <PngFrame bare alt="成品與小誌" src="/studio/prints-table.webp" className="h-full min-h-80 w-full" />
        <PngFrame bare alt="孔版印刷工作室" src="/studio/studio-workshop.webp" className="h-full min-h-80 w-full" />
      </section>

      <article className="riso-intro mx-auto w-full max-w-[980px] px-[clamp(1.75rem,8vw,5.5rem)] py-8 md:py-12">
        <Section en="Output" zh="檔案">
          <p>下單時請分別上傳：</p>
          <ul className="list-disc space-y-3 pl-6">
            <li>分色稿：PDF 或 Adobe Illustrator（.ai），一色一層。</li>
            <li>完稿預覽：PNG 或 JPG，方便我們對照完成效果。</li>
          </ul>
          <p>尺寸、墨色和價錢在下單頁選擇與計算，這一頁不重複報價。</p>
        </Section>

        <Section en="Paper" zh="紙張">
          <p>紙的表面會影響上色和乾燥。請在下單頁選擇我們提供的尺寸；不要假設所有紙都能用來做孔版。</p>
        </Section>

        <Section en="Caution" zh="印刷痕跡">
          <p>
            紙張靠滾輪送進機器。色塊濃、面積大時，紙面有時會留下滾輪經過的痕跡。這是孔版常見現象，設計時可以預留一點空間，或接受它作為印刷質感。
          </p>
        </Section>
      </article>

      <section className="grid gap-8 py-14 md:py-16">
        <div className="page-wrap flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="text-4xl font-black leading-none md:text-6xl">印刷成品</h2>
          <p className="max-w-sm text-sm leading-relaxed">這些是工作室現有的印件，可以看到專色、疊色和孔版的質感。</p>
        </div>
        <ul className="grid w-full gap-2">
          {WIDE_PRINTS.map((frame) => (
            <li key={frame.src}>
              <PngFrame bare alt={frame.alt} src={frame.src} className="aspect-[2/1] w-full md:aspect-[21/8]" />
            </li>
          ))}
        </ul>
        <ul className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
          {FINISHED_PRINTS.map((frame) => (
            <li key={frame.src}>
              <PngFrame bare alt={frame.alt} src={frame.src} className="aspect-square w-full" />
            </li>
          ))}
        </ul>
      </section>

      <div className="riso-intro mx-auto w-full max-w-[980px] px-[clamp(1.75rem,8vw,5.5rem)]">
        <div className="mt-16 flex flex-col gap-6 pb-24 md:mt-20 md:pb-32">
          <p className="font-display text-sm tracking-[0.2em] uppercase">{STUDIO_NAME}</p>
          <div>
            <Button asChild>
              <Link href="/orders/new">建立印單</Link>
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
