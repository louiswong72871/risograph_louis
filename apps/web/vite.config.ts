import path from "node:path";
import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { defineConfig } from "vite";
import vinext from "vinext";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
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
