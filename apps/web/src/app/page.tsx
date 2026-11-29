import type { ReactNode } from "react";
import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

const INK_FRAMES = [
  { src: "/studio/ink-bottles.webp", alt: "洋紅、青、黃墨水" },
  { src: "/studio/drum-separation.webp", alt: "色鼓與分色" },
] as const;

const FINISHED_PRINTS = [
  { src: "/studio/print-cat.webp", alt: "窗台上的貓" },
  { src: "/studio/print-flowers.webp", alt: "綠橙紫花卉" },
  { src: "/studio/print-surf.webp", alt: "粉紅太陽下的衝浪" },
  { src: "/studio/print-tram.webp", alt: "雨中的香港電車" },
] as const;

function StudioSection({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t-2 border-foreground">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="text-4xl font-black leading-none md:text-6xl">{title}</h2>
          <p className="max-w-sm text-sm leading-relaxed">{note}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <main>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 md:grid-cols-[minmax(0,1.2fr)_minmax(16rem,22rem)] md:py-20">
        <div className="grid gap-6">
          <p className="text-xs font-black tracking-[0.32em]">RISOGRAPH</p>
          <h1 className="max-w-4xl text-6xl font-black leading-[0.9] md:text-8xl">{STUDIO_NAME}</h1>
          <p className="max-w-xl text-xl">{STUDIO_TAGLINE}</p>
          <p className="max-w-xl text-base leading-relaxed">
            這裡接專色、小量的孔版印刷。套印可能有一點偏差，墨色也可能有濃淡。那是孔版的手感，不是保證印得和螢幕完全一樣。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-6">
            <Button asChild size="lg" variant="accent" className="w-fit px-8">
              <Link href="/orders/new">建立印單</Link>
            </Button>
            <Link href="/guide" className="text-sm font-black">
              印刷說明
            </Link>
            <Link href="/about" className="text-sm font-black">
              關於／聯絡
            </Link>
          </div>
        </div>
        <PngFrame alt="孔版印刷工作室" src="/studio/studio-workshop.webp" className="aspect-square" />
      </section>
      <StudioSection title="工作室" note="孔版機把印件一張張送出來。">
        <PngFrame alt="孔版印刷機" src="/studio/riso-machine.webp" className="aspect-[30/17]" />
      </StudioSection>
      <StudioSection title="墨色" note="瓶子是墨，圖是色鼓和分色。">
        <ul className="grid gap-6 md:grid-cols-2">
          {INK_FRAMES.map((frame) => (
            <li key={frame.src}>
              <PngFrame alt={frame.alt} src={frame.src} className="aspect-square" />
            </li>
          ))}
        </ul>
      </StudioSection>
      <StudioSection title="印刷成品" note="印好的紙，和一本攤開的小誌。">
        <ul className="grid items-start gap-6 md:grid-cols-2">
          <li>
            <PngFrame alt="成品與小誌" src="/studio/prints-table.webp" className="aspect-square" />
          </li>
          <li>
            <ul className="grid grid-cols-2 gap-6">
              {FINISHED_PRINTS.map((frame) => (
                <li key={frame.src}>
                  <PngFrame alt={frame.alt} src={frame.src} className="aspect-square" />
                </li>
              ))}
            </ul>
          </li>
        </ul>
      </StudioSection>
    </main>
  );
}
