import path from "node:path";
import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { defineConfig } from "vite";
import vinext from "vinext";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const r2EnvNode = path.resolve(projectRoot, "src/lib/r2-env.ts");
const r2EnvWorker = path.resolve(projectRoot, "src/lib/r2-env.worker.ts");

export default defineConfig({
  resolve: {
    alias: {
      [r2EnvNode]: r2EnvWorker,
      "@/lib/r2-env": r2EnvWorker,
    },
  },
  // Isolate Vite from apps/web/.env.local so local-only secrets never ship
  // with the public Workers demo.
  envDir: path.join(projectRoot, "env-demo"),
  plugins: [
    vinext({
      cache: {
        data: kvDataAdapter(),
      },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
