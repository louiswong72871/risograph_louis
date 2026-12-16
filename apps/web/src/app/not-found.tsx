import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="site-copy grid min-h-[55svh] content-center gap-5 py-16">
      <h1 className="misregister text-4xl font-black md:text-6xl">找不到這個頁面</h1>
      <p>請返回首頁，或開始建立新的印單。</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild className="text-foreground"><Link href="/">返回首頁</Link></Button>
        <Button asChild variant="outline"><Link href="/orders/new">下單</Link></Button>
      </div>
    </main>
  );
}
