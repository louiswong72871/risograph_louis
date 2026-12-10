export type DocumentsBucket = {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream | string | Blob,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  head(key: string): Promise<{ size: number; httpMetadata?: { contentType?: string } } | null>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
  } | null>;
};

declare module "cloudflare:workers" {
  export const env: {
    DEMO_STORE?: {
      get(key: string): Promise<string | null>;
      put(key: string, value: string): Promise<void>;
    };
    VINEXT_KV_CACHE?: {
      get(key: string): Promise<string | null>;
      put(key: string, value: string): Promise<void>;
    };
    NEXT_PUBLIC_APP_URL?: string;
    R2_DOCUMENTS?: DocumentsBucket;
  };
}
