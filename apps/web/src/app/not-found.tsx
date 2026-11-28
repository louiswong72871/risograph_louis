import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-4 py-20">
      <h1 className="text-3xl font-black">找不到這個頁面</h1>
      <p className="mt-3 text-muted-foreground">網址可能打錯了，或這張訂單不存在。</p>
      <Button asChild className="mt-6">
        <Link href="/">回工作室首頁</Link>
      </Button>
    </main>
  );
}
