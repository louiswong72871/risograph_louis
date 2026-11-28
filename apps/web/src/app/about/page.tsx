import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STUDIO_AREA, STUDIO_EMAIL, STUDIO_HOURS, STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

const CONTACT = [
  { label: "電郵", value: STUDIO_EMAIL },
  { label: "地區", value: STUDIO_AREA },
  { label: "開放時間", value: STUDIO_HOURS },
] as const;

export default function AboutPage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-8 px-6 py-12">
      <div className="grid gap-3">
        <h1 className="text-5xl font-black">關於／聯絡</h1>
        <p className="text-xl font-black">{STUDIO_NAME}</p>
        <p className="max-w-xl leading-relaxed">{STUDIO_TAGLINE}。這裡做小量專色的孔版印刷。</p>
      </div>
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
      <p className="flex flex-wrap gap-6 text-sm font-black">
        <Link href="/orders/new">建立印單</Link>
        <Link href="/guide">印刷說明</Link>
      </p>
    </main>
  );
}

function shownContact(value: string | null): string {
  if (value && value.trim() !== "") return value;
  return "待填";
}
