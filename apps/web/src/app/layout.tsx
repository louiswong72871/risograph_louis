import type { Metadata } from "next";
import { Noto_Sans_TC } from "next/font/google";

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

export const metadata: Metadata = {
  title: STUDIO_NAME,
  description: `${STUDIO_NAME}：${STUDIO_TAGLINE}。小量專色孔版印刷。`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant" className={`${noto.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <StudioProvider>
          <SiteHeader />
          <DemoBanner />
          <div className="flex-1">{children}</div>
          <footer className="border-t-2 border-foreground px-4 py-6 text-center text-xs text-muted-foreground">
            {STUDIO_NAME} · {STUDIO_TAGLINE}。實體印刷品依 Apple App Store 3.1.3(e)，付款使用 Stripe 或 PayMe，不使用 App 內購。
          </footer>
        </StudioProvider>
      </body>
    </html>
  );
}
