import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { displayContactValue, STUDIO_CONTACT_FIELDS, STUDIO_EN, STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

const textLinkClass =
  "font-bold text-secondary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export const metadata: Metadata = {
  title: `關於／聯絡 · ${STUDIO_NAME}`,
  description: `${STUDIO_NAME}：${STUDIO_TAGLINE}。聯絡方式尚未公布。`,
};

export default function AboutPage() {
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
      <div>
        <p className="text-xs font-bold tracking-[0.22em] text-secondary">{STUDIO_EN}</p>
        <h1 className="mt-2 text-3xl font-black">關於／聯絡</h1>
        <p className="mt-4 text-lg leading-8">
          {STUDIO_NAME}做小量專色的孔版印刷。{STUDIO_TAGLINE}。
        </p>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          紙張、墨色數、印量與交稿方式寫在<Link href="/guide" className={textLinkClass}>印刷說明</Link>。決定要印，就<Link href="/orders/new" className={textLinkClass}>建立印單</Link>。下單前需要登入。
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>聯絡</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm leading-7">
          <p>
            聯絡方式尚未公布。欄位先留空，這裡會顯示「待填」。電郵、電話、地址和營業時間都還沒有。
          </p>
          <dl>
            {STUDIO_CONTACT_FIELDS.map((field) => (
              <ContactLine key={field.id} label={field.label} value={field.value} />
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3 pb-6">
        <Button asChild>
          <Link href="/orders/new">建立印單</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/guide">印刷說明</Link>
        </Button>
      </div>
    </main>
  );
}

function ContactLine({ label, value }: { label: string; value: string }) {
  const pending = value.trim() === "";
  return (
    <div className="grid gap-1 border-b-2 border-foreground py-3 sm:grid-cols-[7rem_1fr] sm:items-baseline sm:gap-3">
      <dt className="font-black">{label}</dt>
      <dd className={pending ? "text-muted-foreground" : undefined}>{displayContactValue(value)}</dd>
    </div>
  );
}
