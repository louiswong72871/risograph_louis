"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

export function artworkAlt(fileName: string | null | undefined): string {
  if (fileName && fileName.trim() !== "") return `稿件：${fileName}`;
  return "這張印單的稿件";
}

export function PngFrame({
  alt,
  src,
  className,
<<<<<<< HEAD
  bleed = false,
=======
  bare = false,
>>>>>>> origin/main
}: {
  alt: string;
  src?: string | null;
  className?: string;
<<<<<<< HEAD
  bleed?: boolean;
=======
  bare?: boolean;
>>>>>>> origin/main
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showImage = Boolean(src) && !failed;

  return (
    <div
      className={cn(
<<<<<<< HEAD
        "relative overflow-hidden bg-card",
        bleed ? "bg-muted" : "aspect-[4/5] border-2 border-foreground",
=======
        "relative overflow-hidden",
        bare ? "bg-transparent" : "aspect-[4/5] border-2 border-foreground bg-card",
>>>>>>> origin/main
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
        <div className="absolute inset-0 grid place-items-end p-4" role="img" aria-label={alt}>
          <p className="text-xs font-black">{alt}</p>
        </div>
      )}
      {bleed ? null : (
        <p className="absolute inset-x-0 top-0 border-b-2 border-foreground bg-card px-2 py-2 text-xs font-black" aria-hidden="true">
          {alt}
        </p>
      )}
<<<<<<< HEAD
=======
      {bare ? null : (
        <p className="absolute inset-x-0 top-0 border-b-2 border-foreground bg-card px-2 py-2 text-xs font-black" aria-hidden="true">
          {alt}
        </p>
      )}
>>>>>>> origin/main
    </div>
  );
}
