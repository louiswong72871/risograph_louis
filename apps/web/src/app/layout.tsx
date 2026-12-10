import type { Metadata } from "next";
import { Archivo_Black, Noto_Sans_TC } from "next/font/google";

import Link from "next/link";

import { DemoBanner } from "@/components/demo-banner";
import { SiteHeader } from "@/components/site-header";
import { StudioProvider } from "@/components/studio-provider";
<<<<<<< HEAD
import { STUDIO_AREA, STUDIO_EMAIL, STUDIO_HOURS, STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
=======
import { readPublishedSiteCopy } from "@/lib/site-content";
>>>>>>> origin/main

import "./globals.css";

const noto = Noto_Sans_TC({
  weight: ["400", "500", "700", "900"],
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: false,
});

const archivo = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
<<<<<<< HEAD
  variable: "--font-archivo",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: STUDIO_NAME,
  description: `${STUDIO_NAME}，${STUDIO_TAGLINE}。選擇紙張、墨色與印量，試算價格、交稿及付款。`,
};
=======
  variable: "--font-display",
  display: "swap",
  preload: false,
});
>>>>>>> origin/main

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const copy = await readPublishedSiteCopy();
  return {
    title: copy.studio_name,
    description: `${copy.studio_name}：${copy.studio_tagline}。學生用的下單與輕量店務系統。`,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const copy = await readPublishedSiteCopy();
  return (
    <html lang="zh-Hant" className={`${noto.variable} ${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <StudioProvider>
<<<<<<< HEAD
          <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-4">跳至主要內容</a>
          <SiteHeader />
          <DemoBanner />
          <div id="main-content" tabIndex={-1} className="flex-1">{children}</div>
          <footer id="contact" className="bg-secondary text-secondary-foreground">
            <div className="flex flex-wrap items-center justify-between gap-6 px-[clamp(1.25rem,5vw,4rem)] py-8 text-sm">
              <div><strong className="text-lg font-black">{STUDIO_NAME}</strong><p className="mt-1">{STUDIO_TAGLINE}</p></div>
              <nav aria-label="頁尾導覽" className="flex flex-wrap gap-6"><Link href="/member">會員</Link><Link href="/orders/new" className="font-bold">下單</Link></nav>
              {STUDIO_EMAIL || STUDIO_AREA || STUDIO_HOURS ? <div className="grid w-full gap-2 border-t border-white/30 pt-5">
                {STUDIO_EMAIL ? <a href={`mailto:${STUDIO_EMAIL}`} className="w-fit underline">{STUDIO_EMAIL}</a> : null}
                {STUDIO_AREA ? <p>{STUDIO_AREA}</p> : null}
                {STUDIO_HOURS ? <p>{STUDIO_HOURS}</p> : null}
              </div> : null}
=======
          <SiteHeader studioName={copy.studio_name} />
          <DemoBanner />
          <div className="flex-1">{children}</div>
          <footer className="bg-secondary text-secondary-foreground">
            <div className="page-pad flex w-full flex-wrap items-center justify-between gap-4 py-6 text-sm font-black">
              <span>{copy.studio_name}</span>
              <span className="max-w-md text-xs font-medium">
                實體印刷品依 Apple App Store 3.1.3(e)，付款使用 Stripe 或 PayMe。
              </span>
              <Link href="/orders/new">建立印單 →</Link>
>>>>>>> origin/main
            </div>
          </footer>
        </StudioProvider>
      </body>
    </html>
  );
}
