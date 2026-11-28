import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

const STUDIO_FRAMES = [
  { alt: "紙張樣本" },
  { alt: "墨色色票" },
  { alt: "印刷成品" },
] as const;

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
        <PngFrame alt="孔版印刷成品" />
      </section>
      <section className="border-t-2 border-foreground">
        <ul className="mx-auto grid max-w-6xl gap-6 px-6 py-12 sm:grid-cols-3">
          {STUDIO_FRAMES.map((frame) => (
            <li key={frame.alt}>
              <PngFrame alt={frame.alt} className="aspect-[4/3]" />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
