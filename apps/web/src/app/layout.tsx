import type { Metadata } from "next";
import { Archivo_Black, Noto_Sans_TC } from "next/font/google";

import Link from "next/link";

import { DemoBanner } from "@/components/demo-banner";
import { SiteHeader } from "@/components/site-header";
import { StudioProvider } from "@/components/studio-provider";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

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

export const metadata: Metadata = {
  title: STUDIO_NAME,
  description: `${STUDIO_NAME}：${STUDIO_TAGLINE}。學生用的下單與輕量店務系統。`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={`${noto.variable} ${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <StudioProvider>
          <SiteHeader />
          <DemoBanner />
          <div className="flex-1">{children}</div>
          <footer className="bg-secondary text-secondary-foreground">
            <div className="page-pad flex w-full flex-wrap items-center justify-between gap-4 py-6 text-sm font-black">
              <span>{STUDIO_NAME}</span>
              <span className="max-w-md text-xs font-medium">
                實體印刷品依 Apple App Store 3.1.3(e)，付款使用 Stripe 或 PayMe。
              </span>
              <Link href="/orders/new">建立印單 →</Link>
            </div>
          </footer>
        </StudioProvider>
      </body>
    </html>
  );
}
