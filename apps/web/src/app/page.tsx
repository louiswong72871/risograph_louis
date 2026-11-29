import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { STUDIO_EN, STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

const MARQUEE = ["專色", "小量", "孔版印刷"] as const;
const MARQUEE_TONES = [
  "bg-primary text-primary-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-spot-teal text-foreground",
] as const;

const BANDS = [
  {
    href: "/guide",
    index: "01",
    title: "印刷說明",
    body: "下單前先看規格、檔案怎麼交，以及孔版會有的不完美。",
    className: "bg-primary text-primary-foreground",
  },
  {
    href: "/orders/new",
    index: "02",
    title: "建立印單",
    body: STUDIO_TAGLINE,
    className: "bg-secondary text-secondary-foreground",
  },
  {
    href: "/about",
    index: "03",
    title: "關於",
    body: "這裡做小量專色的孔版印刷。",
    className: "bg-accent text-accent-foreground",
  },
] as const;

const INK_FRAMES = [
  { src: "/studio/ink-bottles.webp", alt: "洋紅、青、黃墨水" },
  { src: "/studio/drum-separation.webp", alt: "色鼓與分色" },
] as const;

const WIDE_PRINT = { src: "/studio/print-surf.webp", alt: "粉紅太陽下的衝浪" } as const;

const FINISHED_PRINTS = [
  { src: "/studio/print-cat.webp", alt: "窗台上的貓" },
  { src: "/studio/print-flowers.webp", alt: "綠橙紫花卉" },
  { src: "/studio/print-tram.webp", alt: "雨中的香港電車" },
] as const;

export default function HomePage() {
  const marqueeUnit = Array.from({ length: 4 }, () => MARQUEE).flat();
  const marquee = [...marqueeUnit, ...marqueeUnit];

  return (
    <main>
      <section className="relative min-h-[70vh] w-full md:min-h-[82vh]">
        <PngFrame
          bare
          alt="孔版印刷機"
          src="/studio/riso-machine.webp"
          className="absolute inset-0 h-full w-full"
        />
        <div className="relative z-10 flex min-h-[70vh] items-end md:min-h-[82vh]">
          <div className="page-pad w-full bg-background/92 py-8 md:py-10">
            <p className="font-display text-xs tracking-[0.28em] uppercase">{STUDIO_EN}</p>
            <h1 className="misregister-lg mt-2 max-w-5xl text-6xl font-black leading-[0.9] md:text-8xl">{STUDIO_NAME}</h1>
            <p className="mt-4 max-w-xl text-lg">{STUDIO_TAGLINE}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/orders/new">建立印單</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/guide">印刷說明</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="w-full overflow-hidden border-y-2 border-foreground" aria-hidden="true">
        <div className="marquee-track flex w-max">
          {marquee.map((phrase, index) => (
            <span
              key={`${phrase}-${index}`}
              className={`px-8 py-3 text-sm font-black tracking-[0.2em] whitespace-nowrap ${MARQUEE_TONES[index % MARQUEE_TONES.length]}`}
            >
              {phrase}
            </span>
          ))}
        </div>
      </div>

      <section className="grid w-full md:grid-cols-2">
        <div className="page-pad flex flex-col justify-center gap-5 py-14 md:py-20">
          <h2 className="max-w-xl text-4xl font-black leading-none md:text-6xl">{STUDIO_TAGLINE}</h2>
          <p className="max-w-xl text-base leading-relaxed">
            這裡接專色、小量的孔版印刷。套印可能有一點偏差，墨色也可能有濃淡。那是孔版的手感，不是保證印得和螢幕完全一樣。
          </p>
          <Link href="/guide" className="w-fit text-sm font-black">
            印刷說明 →
          </Link>
        </div>
        <PngFrame bare alt="成品與小誌" src="/studio/prints-table.webp" className="h-full min-h-80 w-full" />
      </section>

      <section className="grid w-full md:grid-cols-3">
        {BANDS.map((band) => (
          <Link key={band.href} href={band.href} className={`page-pad flex flex-col gap-3 py-10 md:py-14 ${band.className}`}>
            <span className="font-display text-sm tracking-[0.16em]">{band.index}</span>
            <span className="text-3xl font-black leading-none md:text-4xl">{band.title}</span>
            <span className="max-w-sm text-sm leading-relaxed">{band.body}</span>
          </Link>
        ))}
      </section>

      <section className="grid w-full md:grid-cols-2">
        <PngFrame
          bare
          alt="孔版印刷工作室"
          src="/studio/studio-workshop.webp"
          className="h-full min-h-[22rem] w-full"
        />
        <div className="page-pad flex flex-col justify-center gap-5 py-14 md:py-20">
          <p className="text-xs font-black tracking-[0.2em] text-primary">工作室</p>
          <h2 className="max-w-xl text-4xl font-black leading-none md:text-6xl">孔版機把印件一張張送出來。</h2>
          <p className="max-w-md leading-relaxed">{STUDIO_TAGLINE}。這裡做小量專色的孔版印刷。</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/orders/new">建立印單</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/guide">印刷說明</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="grid gap-8 py-14 md:py-16">
        <div className="page-wrap flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="text-4xl font-black leading-none md:text-6xl">墨色</h2>
          <p className="max-w-sm text-sm leading-relaxed">瓶子是墨，圖是色鼓和分色。</p>
        </div>
        <ul className="grid w-full gap-2 md:grid-cols-2">
          {INK_FRAMES.map((frame) => (
            <li key={frame.src}>
              <PngFrame bare alt={frame.alt} src={frame.src} className="aspect-[4/3] w-full" />
            </li>
          ))}
        </ul>
        <div className="page-wrap flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <h2 className="text-4xl font-black leading-none md:text-6xl">印刷成品</h2>
          <p className="max-w-sm text-sm leading-relaxed">印好的紙，和一本攤開的小誌。</p>
        </div>
        <PngFrame bare alt={WIDE_PRINT.alt} src={WIDE_PRINT.src} className="aspect-[2/1] w-full md:aspect-[21/8]" />
        <ul className="grid w-full grid-cols-2 gap-2 md:grid-cols-3">
          {FINISHED_PRINTS.map((frame) => (
            <li key={frame.src}>
              <PngFrame bare alt={frame.alt} src={frame.src} className="aspect-square w-full" />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
