import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { HomeMotion } from "@/components/home-motion";
import { readPublishedSiteCopy } from "@/lib/site-content";
import { studioImage } from "@/lib/public-media";
import "./home-motion.css";

export default async function HomePage() {
  const copy = await readPublishedSiteCopy();
  return (
    <HomeMotion>
      <section className="print-scene grid w-full content-center gap-8 px-[clamp(1.25rem,5vw,5rem)] py-10 md:py-14" aria-labelledby="studio-heading">
        <div className="grid items-end gap-6 md:grid-cols-[minmax(0,1fr)_minmax(14rem,22rem)]">
          <div>
            <h1 id="studio-heading" className="misregister-lg text-[clamp(3rem,8.5vw,8rem)] leading-tight font-black tracking-tight">{copy.studio_name}</h1>
            <p className="mt-3 text-lg font-bold md:text-xl">{copy.studio_tagline}</p>
          </div>
          <div className="grid gap-4">
            <p className="max-w-sm text-sm leading-7">一張稿件，幾層墨色。把想法印成海報、小誌或一份可以拿在手上的作品。</p>
            <Link href="/orders/new" className="float-action flex min-h-14 items-center justify-between gap-4 bg-secondary px-5 py-4 text-base font-bold text-secondary-foreground">
              開始下單 <ArrowUpRight aria-hidden="true" size={22} />
            </Link>
          </div>
        </div>
        <figure className="relative aspect-[16/9] max-h-[56svh] w-full overflow-hidden">
          <Image src={studioImage("riso-machine.webp")} alt="粉藍孔版印刷機及出紙的插圖示意" fill unoptimized priority sizes="100vw" className="object-contain" />
        </figure>
        <a href="#risograph" className="flex w-fit items-center gap-3 py-2 text-sm font-bold">
          認識 Risograph <ArrowDown aria-hidden="true" size={18} />
        </a>
      </section>

      <section id="risograph" className="print-scene grid w-full items-center gap-10 bg-primary px-[clamp(1.25rem,6vw,6rem)] py-12 text-foreground md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] md:gap-16" aria-labelledby="risograph-heading">
        <div className="grid content-center gap-6">
          <h2 id="risograph-heading" data-riso-motion="type" className="text-[clamp(2.6rem,6vw,5.5rem)] leading-tight font-black">
            專色<br /><span className="ink-stroke"><span className="type-line">逐色疊印</span></span>
          </h2>
          <div data-riso-motion="reveal" className="grid max-w-lg gap-4 text-base leading-8 md:text-lg">
            <p>一種墨色，一張版。各色依序疊印，交疊之處形成新的色彩。</p>
            <p>每份印件可選 1 至 3 色。多色稿件需分版，套印可能有輕微偏差，油墨也會隨印製而變化。</p>
          </div>
          <div className="flex items-center gap-2" aria-label="螢光粉、印刷藍及黃墨示意">
            <span className="size-10 border-2 border-foreground bg-[#FF48B0]" />
            <span className="size-10 border-2 border-foreground bg-[#0078BF]" />
            <span className="size-10 border-2 border-foreground bg-[#FFE800]" />
          </div>
        </div>
        <figure data-riso-motion="reveal" className="relative aspect-[4/3] overflow-hidden bg-card">
          <Image src={studioImage("drum-separation.webp")} alt="色鼓、單色分版及逐色疊印示意" fill unoptimized sizes="(min-width: 768px) 55vw, 100vw" className="object-contain" />
          <figcaption className="absolute right-0 bottom-0 bg-card px-3 py-2 text-xs font-bold">色鼓與分版示意</figcaption>
        </figure>
      </section>

      <section id="paper" className="print-scene grid w-full items-center gap-10 bg-secondary px-[clamp(1.25rem,6vw,6rem)] py-12 text-secondary-foreground lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)] lg:gap-16" aria-labelledby="paper-heading">
        <div className="grid min-w-0 grid-cols-[minmax(0,1.2fr)_minmax(0,.8fr)] items-center gap-4 sm:gap-6">
          <figure data-riso-motion="reveal" className="relative aspect-[3/4] overflow-hidden bg-background p-3 shadow-sm">
            <Image src={studioImage("print-tram.webp")} alt="城市電車孔版風格海報示意" fill unoptimized sizes="(min-width: 1024px) 32vw, 60vw" className="object-cover" />
          </figure>
          <div className="grid gap-4 sm:gap-6">
            <figure data-riso-motion="reveal" className="relative aspect-[4/3] overflow-hidden">
              <Image src={studioImage("prints-table.webp")} alt="紙張、印件及小誌示意" fill unoptimized sizes="(min-width: 1024px) 20vw, 40vw" className="object-cover" />
            </figure>
            <figure data-riso-motion="reveal" className="relative aspect-[4/5] overflow-hidden">
              <Image src={studioImage("print-flowers.webp")} alt="草綠、紫與橙色的印件示意" fill unoptimized sizes="(min-width: 1024px) 20vw, 40vw" className="object-cover" />
            </figure>
          </div>
        </div>
        <div data-riso-motion="reveal" className="grid content-center gap-6">
          <h2 id="paper-heading" className="ink-stroke text-5xl leading-tight font-black md:text-7xl">紙張</h2>
          <p className="max-w-md text-base leading-8 md:text-lg">紙張與墨色共同決定印件的質感。從 A3、A4、A5、A6 或自訂尺寸開始準備你的圖像。</p>
          <p className="max-w-md text-base leading-8">稿件與印件尺寸一致，重要文字與圖像記得留出裁切邊距。</p>
        </div>
      </section>

      <section id="small-run" className="print-scene grid w-full items-center gap-8 bg-accent px-[clamp(1.25rem,6vw,6rem)] py-12 text-accent-foreground md:grid-cols-2 md:gap-16" aria-labelledby="small-run-heading">
        <div className="grid content-center gap-6">
          <h2 id="small-run-heading" data-riso-motion="reveal" className="text-5xl leading-tight font-black md:text-7xl">小量印刷<br />即時試算</h2>
          <p className="max-w-md text-base leading-8 md:text-lg">選 10、50 或 100 張。選好尺寸與色數，即可確認總額，再選擇稿件及登入會員付款。</p>
          <Link href="/orders/new" className="float-action flex min-h-14 w-full max-w-sm items-center justify-between gap-3 bg-foreground px-5 py-4 font-bold text-background">
            選規格與看價格 <ArrowUpRight aria-hidden="true" size={22} />
          </Link>
        </div>
        <figure className="paper-machine" data-riso-motion="print" aria-label="孔版印刷出紙示意動畫">
          <div className="paper-mouth" aria-hidden="true" />
          <div className="paper-track">
            <div className="paper-sheet">
              <div className="sheet-picture">
                <Image src={studioImage("print-surf.webp")} alt="粉紅夕陽與藍色海浪的孔版風格印件" fill unoptimized sizes="300px" className="object-contain" />
              </div>
              <div className="grid gap-1">
                <span className="font-latin text-[clamp(1.75rem,4vw,3.5rem)] leading-none font-black">RISO</span>
                <span className="text-xs font-bold">孔版印務社 · 印件示意</span>
              </div>
            </div>
          </div>
          <figcaption className="mt-2 text-center text-sm font-bold">紙張從印機送出</figcaption>
        </figure>
      </section>
    </HomeMotion>
  );
}
