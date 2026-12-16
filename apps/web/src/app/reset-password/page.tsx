"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { MemberAuthForm } from "@/components/member-auth-form";

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="site-copy py-12">正在載入…</main>}>
      <ResetForm />
    </Suspense>
  );
}

function ResetForm() {
  const search = useSearchParams();
  return (
    <main className="mx-auto max-w-lg px-6 py-12 md:py-20">
      <h1 className="misregister mb-8 text-4xl font-black">會員密碼</h1>
      <div className="border-2 border-foreground bg-card p-6 md:p-8">
        <MemberAuthForm reset returnTo={search.get("next") ?? "/member"} />
      </div>
    </main>
  );
}
