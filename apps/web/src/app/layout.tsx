import type { Metadata } from "next";
import { Archivo_Black, Noto_Sans_TC } from "next/font/google";

import { DemoBanner } from "@/components/demo-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StudioProvider } from "@/components/studio-provider";
import { readPublishedSiteCopy } from "@/lib/site-content";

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
  return (
    <html lang="zh-Hant" className={`${noto.variable} ${archivo.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <StudioProvider>
          <SiteHeader studioName={copy.studio_name} />
          <DemoBanner />
          <div className="flex-1">{children}</div>
          <SiteFooter studioName={copy.studio_name} />
        </StudioProvider>
      </body>
    </html>
  );
}
