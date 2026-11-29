declare module "cloudflare:workers" {
  export const env: {
    DEMO_STORE?: {
      get(key: string): Promise<string | null>;
      put(key: string, value: string): Promise<void>;
    };
    NEXT_PUBLIC_APP_URL?: string;
  };
}
