"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="px-4 py-12">登入</main>}>
      <LoginPageContent />
    </Suspense>
  );
}

function LoginPageContent() {
  const search = useSearchParams();

  return (
    <main className="grid w-full md:min-h-[calc(100svh-var(--site-header,0px))] md:grid-cols-2">
      <div className="relative hidden overflow-hidden md:block">
        <Image
          src="/studio/prints-table.webp"
          alt="桌面上的孔版印件與小誌"
          fill
          sizes="(min-width: 768px) 50vw, 1px"
          className="object-cover"
        />
      </div>
      <div className="mx-auto w-full max-w-lg self-center px-6 py-10 sm:px-10 md:py-14">
        <LoginForm
          mode={search.get("mode")}
          authError={search.get("error")}
          passwordUpdated={search.get("updated") === "1"}
          returnTo={search.get("next")}
        />
      </div>
    </main>
  );
}
