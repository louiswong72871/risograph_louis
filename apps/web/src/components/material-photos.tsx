"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { Photo, Photos } from "@/lib/materials";

export function useMaterialPhotos(revision = 0) {
  const [photos, setPhotos] = useState<Photos>({});
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/materials", { cache: "no-store" });
        const body = await response.json();
        if (active) setPhotos(body.photos ?? {});
      } catch {
        if (active) setPhotos({});
      }
    }
    void load();
    return () => { active = false; };
  }, [revision]);
  return photos;
}

export function ReferencePhoto({ photo, fallback }: { photo?: Photo; fallback?: Photo }) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = [photo, fallback].find(item => item && !failed.includes(item.src));
  if (!source) return null;
  return <Image src={source.src} alt={source.alt} width={fallback ? 88 : 80} height={fallback ? 56 : 64}
    loading="lazy" unoptimized
    className={fallback ? "mx-auto block h-14 w-[5.5rem] object-contain" : "mx-auto block h-12 w-16 object-cover"}
    onError={() => setFailed(previous => [...previous, source.src])} />;
}
