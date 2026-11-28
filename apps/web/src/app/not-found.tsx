import Link from "next/link";

import { PngFrame } from "@/components/png-frame";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-lg px-6 py-20">
      <PngFrame alt="找不到的頁面" className="mb-6 aspect-[4/3]" />
      <h1 className="text-3xl font-black">找不到</h1>
      <Button asChild className="mt-6">
        <Link href="/">回工作室首頁</Link>
      </Button>
    </main>
  );
}
