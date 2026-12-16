import type { DocumentsBucket } from "@/types/cloudflare-workers";

/** Used by Node (`next dev`, Vitest). The vinext build remaps this to `r2-env.worker.ts`. */
export function readDocumentsBucket(): DocumentsBucket | null {
  return null;
}
