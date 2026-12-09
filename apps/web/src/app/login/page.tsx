"use client";

import { Suspense } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MemberAuthForm } from "@/components/member-auth-form";
import { useStudio } from "@/components/studio-provider";
import { studioImage } from "@/lib/public-media";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="site-copy py-12">正在載入登入頁…</main>}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const search = useSearchParams();
  const { user } = useStudio();
  return (
    <main className="grid min-h-[calc(100svh-var(--site-header,0px))] md:grid-cols-2">
      <section className="flex flex-col justify-center px-6 py-10 sm:px-12 md:py-16">
        <div className="mx-auto grid w-full max-w-md gap-5">
          <h1 className="misregister text-4xl font-black md:text-5xl">會員</h1>
          {user ? <div className="grid gap-4 border-y border-foreground/30 py-6"><p className="break-all">已登入 {user.displayName}</p><Button asChild className="w-fit text-foreground"><Link href="/member">前往會員頁</Link></Button></div> : <MemberAuthForm returnTo={search.get("next") ?? "/member"} initialError={Boolean(search.get("error"))} />}
          <Link href="/orders/new" className="w-fit py-2 text-sm font-bold underline underline-offset-4">前往下單</Link>
        </div>
      </section>
      <div className="relative hidden min-h-80 md:block">
        <Image src={studioImage("print-flowers.webp")} alt="綠橙紫專色花卉印件示意" fill unoptimized sizes="50vw" className="object-cover" />
      </div>
    </main>
  );
}
