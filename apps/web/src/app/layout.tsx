import type { Metadata } from "next";
import { Archivo_Black, Noto_Sans_TC } from "next/font/google";

import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import { StudioProvider } from "@/components/studio-provider";
import { STUDIO_AREA, STUDIO_EMAIL, STUDIO_HOURS } from "@/lib/brand";
import { readPublicConfig } from "@/lib/public-config";
import { readPublishedSiteCopy } from "@/lib/site-content";
import { visibleSiteBanner } from "@/lib/site-copy";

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
  variable: "--font-display",
  display: "swap",
  preload: false,
});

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
  const publicConfig = readPublicConfig(copy.studio_name);
  return (
    <html lang="zh-Hant" className={`${noto.variable} ${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <StudioProvider initialConfig={publicConfig}>
          <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-card focus:p-4">
            跳至主要內容
          </a>
          <SiteHeader studioName={copy.studio_name} banner={visibleSiteBanner(copy)} />
          <div id="main-content" tabIndex={-1} className="flex-1">{children}</div>
          <footer className="bg-secondary text-secondary-foreground">
            <div className="page-pad flex w-full flex-wrap items-center justify-between gap-4 py-6 text-sm font-black">
              <div className="grid gap-1">
                <span>{copy.studio_name}</span>
                {STUDIO_EMAIL && <a className="font-medium underline" href={`mailto:${STUDIO_EMAIL}`}>{STUDIO_EMAIL}</a>}
                {STUDIO_AREA && <span className="font-medium">{STUDIO_AREA}</span>}
                {STUDIO_HOURS && <span className="font-medium">{STUDIO_HOURS}</span>}
              </div>
              <nav aria-label="頁尾導覽" className="flex flex-wrap gap-x-5 gap-y-2">
                <Link href="/about">關於工作室</Link>
                <Link href="/about#studio-info">工作室資訊</Link>
                <Link href="/about#print-process">交稿說明</Link>
                <Link href="/orders/new">建立印單 →</Link>
              </nav>
            </div>
          </footer>
        </StudioProvider>
      </body>
    </html>
  );
}
