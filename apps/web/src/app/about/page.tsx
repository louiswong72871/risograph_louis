<<<<<<< HEAD
import { redirect } from "next/navigation";

export default function AboutPage() {
  redirect("/");
=======
import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_AREA, STUDIO_EMAIL, STUDIO_EN, STUDIO_HOURS } from "@/lib/brand";
import { readPublishedSiteCopy } from "@/lib/site-content";

const CONTACT = [
  { label: "電郵", value: STUDIO_EMAIL },
  { label: "地區", value: STUDIO_AREA },
  { label: "開放時間", value: STUDIO_HOURS },
] as const;

export default async function AboutPage() {
  const copy = await readPublishedSiteCopy();
  return (
    <main>
      <div className="page-wrap grid gap-4 py-12 md:py-16">
        <p className="font-display text-sm tracking-[0.24em] uppercase">{STUDIO_EN}</p>
        <h1 className="misregister-lg max-w-5xl text-6xl font-black leading-[0.9] md:text-8xl">關於／聯絡</h1>
        <p className="text-xl font-black">{copy.studio_name}</p>
        <p className="max-w-xl leading-relaxed">{copy.studio_tagline}。這裡做小量專色的孔版印刷。</p>
      </div>
      <section className="grid w-full md:grid-cols-2">
        <PngFrame bare alt="孔版印刷工作室" src="/studio/studio-workshop.webp" className="h-full min-h-80 w-full" />
        <div className="page-pad flex flex-col justify-center gap-8 py-12 md:py-16">
          <Card>
            <CardHeader>
              <CardTitle>聯絡</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm">
                {CONTACT.map((item) => (
                  <div key={item.label} className="grid gap-1 border-t-2 border-foreground pt-3">
                    <dt className="text-xs font-black tracking-[0.16em]">{item.label}</dt>
                    <dd>{shownContact(item.value)}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link href="/orders/new">建立印單</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}

function shownContact(value: string | null): string {
  if (value && value.trim() !== "") return value;
  return "待填";
>>>>>>> origin/main
}
