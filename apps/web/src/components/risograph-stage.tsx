"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";

import { STUDIO_EN, STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import { printContrasts, type PrintContrastId } from "@/lib/print-contrasts";
import { studioImage } from "@/lib/public-media";

import "./risograph-stage.css";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

type Tone = "card" | "yellow" | "blue" | "black" | "pink";

type Topic = {
  id: string;
  en: string;
  zh: string;
  paragraphs: readonly string[];
  src: string;
  alt: string;
  tone: Tone;
  href?: string;
  hrefLabel?: string;
  fill?: boolean;
};

function topic(
  id: PrintContrastId,
  en: string,
  zh: string,
  paragraphs: readonly string[],
  tone: Tone,
  fill = false,
): Topic {
  const image = printContrasts[id];
  return { id, en, zh, paragraphs, src: studioImage(image.file), alt: image.alt, tone, fill };
}

const topics: Topic[] = [
  topic(
    "stencil",
    "Stencil",
    "模版",
    ["Risograph 是孔版印刷的一種。每種專色會先做成一張模版，油墨再從模版的空隙印到紙上。多一色，就多一張模版、多一次過機，費用也會隨之增加。我們一張單最多三色。"],
    "card",
    true,
  ),
  topic(
    "registration",
    "Mis-registration",
    "套印偏差",
    ["孔版幾乎一定會有輕微錯位。同一檔印出來的每一張，都不會完全一樣。多色作品要重複過機，錯位通常更明顯。如果作品必須精確對位，要先衡量是否適合用孔版。"],
    "blue",
  ),
  topic(
    "tone",
    "Level",
    "濃淡",
    ["深淺是用網點疏密來表現：越深，網點越密。不是數碼印刷那種連續色調。"],
    "card",
  ),
  topic(
    "ink",
    "Ink",
    "油墨",
    ["孔版用專色油墨，不是螢幕上的四色混合。大面積色塊有時會不夠均勻，也可能比較容易擦到。螢幕上看到的顏色，不能當作實物保證。"],
    "black",
  ),
  topic(
    "coloring",
    "Coloring",
    "疊色",
    ["油墨通常比較透，兩色重疊會混出另一種顏色。這可以當成設計手法。如果不要混色，就要在重疊的位置留空；留空後若有輕微錯位，中間可能露出紙白。"],
    "card",
  ),
  topic(
    "preview",
    "Preview",
    "預覽",
    ["在分色稿裡把各色圖層設成疊加（multiply），可以大概預覽混色後的效果。預覽只能當參考：實物會因紙張和印刷條件而有差異，也不能在螢幕上準確對色。"],
    "pink",
  ),
  {
    id: "output",
    en: "Output",
    zh: "檔案",
    paragraphs: ["下單時，每種墨色各交一份 PDF 或 Adobe Illustrator（.ai），每份最多 20 MB。各色稿件使用相同頁面尺寸和對齊位置。"],
    src: studioImage("drum-separation.webp"),
    alt: "色鼓與逐色分版",
    tone: "card",
    href: "/about#print-process",
    hrefLabel: "查看下單與交稿流程",
  },
  {
    id: "paper",
    en: "Paper",
    zh: "紙張",
    paragraphs: ["紙的表面會影響上色和乾燥。請在下單頁選擇我們提供的尺寸；不要假設所有紙都能用來做孔版。"],
    src: studioImage("prints-table.webp"),
    alt: "桌上的小誌與印件",
    tone: "yellow",
  },
  {
    id: "caution",
    en: "Caution",
    zh: "印刷痕跡",
    paragraphs: ["紙張靠滾輪送進機器。色塊濃、面積大時，紙面有時會留下滾輪經過的痕跡。這是孔版常見現象，設計時可以預留一點空間，或接受它作為印刷質感。"],
    src: studioImage("riso-machine.webp"),
    alt: "孔版印刷機",
    tone: "card",
  },
];

function TopicBlock({ item }: { item: Topic }) {
  return (
    <section className={item.fill ? "topic topic-fill" : "topic"} aria-labelledby={`topic-${item.id}`}>
      <div className="split-copy" data-tone={item.tone}>
        <p className="split-en font-display">{item.en}</p>
        <h2 id={`topic-${item.id}`} className="split-title">{item.zh}</h2>
        <div className="split-body">
          {item.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {item.href && item.hrefLabel ? (
            <p>
              <Link href={item.href} className="split-link">{item.hrefLabel}</Link>
            </p>
          ) : null}
        </div>
      </div>
      <figure className="topic-divider">
        <div className="divider-photo">
          <Image src={item.src} alt={item.alt} fill unoptimized sizes="100vw" className="object-cover" />
        </div>
      </figure>
    </section>
  );
}

export function RisographStage() {
  const root = useRef<HTMLElement>(null);

  useGSAP(() => {
    const scope = root.current;
    if (!scope) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    gsap.from(".hero-line", {
      y: 28,
      autoAlpha: 0,
      duration: 0.85,
      stagger: 0.12,
      ease: "power3.out",
    });

    scope.querySelectorAll<HTMLElement>(".topic").forEach((topicRow) => {
      const photo = topicRow.querySelector(".divider-photo");
      gsap.fromTo(photo, { autoAlpha: 0 }, {
        autoAlpha: 1,
        ease: "none",
        scrollTrigger: {
          trigger: photo,
          start: "top bottom",
          end: "top 55%",
          scrub: 0.85,
        },
      });
      gsap.from(topicRow.querySelectorAll(".split-en, .split-title, .split-body"), {
        y: 32,
        autoAlpha: 0,
        duration: 0.85,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: { trigger: topicRow, start: "top 75%", once: true },
      });
    });

    gsap.from(".order-sheet", {
      yPercent: -108,
      duration: 1.25,
      ease: "power3.inOut",
      scrollTrigger: { trigger: ".order-press", start: "top 72%", once: true },
    });

    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!canHover) return;

    const cleanups: Array<() => void> = [];
    const press = scope.querySelector<HTMLElement>(".order-press");
    const sheet = scope.querySelector(".order-sheet");
    if (press && sheet) {
      const enter = () => gsap.to(sheet, { y: 16, duration: 0.4, ease: "power3.out" });
      const leave = () => gsap.to(sheet, { y: 0, duration: 0.5, ease: "power3.out" });
      press.addEventListener("pointerenter", enter);
      press.addEventListener("pointerleave", leave);
      cleanups.push(() => {
        press.removeEventListener("pointerenter", enter);
        press.removeEventListener("pointerleave", leave);
      });
    }

    return () => {
      cleanups.forEach((cleanup) => cleanup());
    };
  }, { scope: root });

  return (
    <main ref={root} className="riso-stage">
      <section className="intro-screen">
        <div className="intro-slogan">
          <p className="hero-line text-sm font-black">{STUDIO_NAME}</p>
          <p className="hero-line font-display text-lg uppercase tracking-[0.08em]">{STUDIO_EN}</p>
          <h1 className="hero-line hero-title misregister-lg font-black">{STUDIO_TAGLINE}</h1>
        </div>
        <div className="intro-black">
          <p className="hero-line">
            孔版印刷和數碼印刷不一樣。下單前，先了解它的特性和限制，再決定作品是否適合用這種方法印。
          </p>
        </div>
      </section>

      {topics.map((item) => (
        <TopicBlock key={item.id} item={item} />
      ))}

      <Link href="/orders/new" className="order-press">
        <p className="press-kicker">{STUDIO_TAGLINE}</p>
        <div className="press-stage">
          <div className="press-mouth" aria-hidden="true" />
          <div className="press-track">
            <div className="order-sheet">
              <div className="sheet-art">
                <Image src={studioImage("print-surf.webp")} alt="" fill unoptimized sizes="400px" className="object-contain" />
              </div>
              <strong>建立印單</strong>
            </div>
          </div>
        </div>
      </Link>
    </main>
  );
}
