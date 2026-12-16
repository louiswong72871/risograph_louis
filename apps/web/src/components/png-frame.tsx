"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

export function artworkAlt(fileName: string | null | undefined): string {
  if (fileName && fileName.trim() !== "") return `稿件：${fileName}`;
  return "這張印單的稿件";
}

export function PngFrame({
  alt,
  src,
  className,
  bare = false,
}: {
  alt: string;
  src?: string | null;
  className?: string;
  bare?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const [previousSrc, setPreviousSrc] = useState(src);

  if (src !== previousSrc) {
    setPreviousSrc(src);
    setFailed(false);
  }

  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={cn(
        "relative overflow-hidden",
        bare ? "bg-transparent" : "aspect-[4/5] border-2 border-foreground bg-card",
        className,
      )}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={alt}
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0" role="img" aria-label={alt} />
      )}
      {bare ? null : (
        <p className="absolute inset-x-0 top-0 border-b-2 border-foreground bg-card px-2 py-2 text-xs font-black" aria-hidden="true">
          {alt}
        </p>
      )}
    </div>
  );
}
