import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { STUDIO_EN } from "@/lib/brand";
import { readPublishedSiteCopy } from "@/lib/site-content";

const MARQUEE = ["專色", "小量", "孔版印刷"] as const;
const MARQUEE_TONES = [
  "bg-primary text-primary-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-spot-teal text-foreground",
] as const;

const BANDS = [
  {
    href: "/orders/new",
    index: "01",
    titleKey: "home_step_2_title",
    bodyKey: "home_step_2_body",
    className: "bg-secondary text-secondary-foreground",
    image: { src: "/studio/studio-workshop.webp", alt: "孔版印刷工作室" },
  },
  {
    href: "/about",
    index: "02",
    titleKey: "home_step_3_title",
    bodyKey: "home_step_3_body",
    className: "bg-accent text-accent-foreground",
    image: { src: "/studio/prints-table.webp", alt: "成品與小誌" },
  },
] as const;

export default async function HomePage() {
  const copy = await readPublishedSiteCopy();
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
          <div className="page-pad w-full bg-background/92 py-10 md:py-14">
            <p className="font-display text-xs tracking-[0.28em] uppercase">{STUDIO_EN}</p>
            <h1 className="misregister-lg mt-3 max-w-5xl text-6xl font-black leading-[0.9] md:text-8xl">{copy.studio_name}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed">{copy.studio_tagline}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/orders/new">建立印單</Link>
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

      <section className="page-pad flex flex-col justify-center gap-8 py-32 md:py-44">
        <h2 className="max-w-3xl text-4xl font-black leading-none md:text-6xl">{copy.studio_tagline}</h2>
        <p className="max-w-2xl text-base leading-relaxed whitespace-pre-wrap">{copy.home_intro}</p>
      </section>

      <section className="w-full">
        <Link href={BANDS[1].href} className="block">
          <span className={`page-pad flex flex-col gap-6 py-24 md:py-32 ${BANDS[1].className}`}>
            <span className="font-display text-sm tracking-[0.16em]">{BANDS[1].index}</span>
            <span className="text-3xl font-black leading-none md:text-5xl">{copy[BANDS[1].titleKey]}</span>
            <span className="max-w-xl text-base leading-relaxed whitespace-pre-wrap">{copy[BANDS[1].bodyKey]}</span>
          </span>
          <PngFrame
            bare
            alt={BANDS[1].image.alt}
            src={BANDS[1].image.src}
            className="aspect-[4/3] w-full md:aspect-[16/9]"
          />
        </Link>
      </section>

      <section className="w-full">
        <Link href={BANDS[0].href} className="block">
          <span className={`page-pad flex flex-col gap-6 py-24 md:py-32 ${BANDS[0].className}`}>
            <span className="font-display text-sm tracking-[0.16em]">{BANDS[0].index}</span>
            <span className="text-3xl font-black leading-none md:text-5xl">{copy[BANDS[0].titleKey]}</span>
            <span className="max-w-xl text-base leading-relaxed whitespace-pre-wrap">{copy[BANDS[0].bodyKey]}</span>
          </span>
          <PngFrame
            bare
            alt={BANDS[0].image.alt}
            src={BANDS[0].image.src}
            className="aspect-[4/3] w-full md:aspect-[16/9]"
          />
        </Link>
      </section>
    </main>
  );
}
