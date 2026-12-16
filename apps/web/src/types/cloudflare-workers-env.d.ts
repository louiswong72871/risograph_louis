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
    R2_DOCUMENTS?: import("./cloudflare-workers").DocumentsBucket;
  };
}
